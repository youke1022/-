// 视觉反馈：显示通知
export function showNotification(title, message) {
  if (Notification.permission !== 'granted') {
    Notification.requestPermission();
    return;
  }
  
  new Notification(title, {
    body: message,
    icon: 'icons/icon48.png'
  });
}

// 视觉反馈：页面提示
export function showPageAlert(message, type = 'info') {
  // 创建提示元素
  const alertElement = document.createElement('div');
  alertElement.textContent = message;
  alertElement.style.position = 'fixed';
  alertElement.style.bottom = '20px';
  alertElement.style.right = '20px';
  alertElement.style.padding = '10px 20px';
  alertElement.style.borderRadius = '4px';
  alertElement.style.color = 'white';
  alertElement.style.zIndex = '9999';
  
  // 根据类型设置样式
  switch (type) {
    case 'success':
      alertElement.style.backgroundColor = '#00C851';
      break;
    case 'error':
      alertElement.style.backgroundColor = '#ff4444';
      break;
    case 'warning':
      alertElement.style.backgroundColor = '#FFC107';
      break;
    default:
      alertElement.style.backgroundColor = '#33b5e5';
  }
  
  // 添加到页面
  document.body.appendChild(alertElement);
  
  // 3秒后移除
  setTimeout(() => {
    alertElement.remove();
  }, 3000);
}

// 听觉反馈：播放声音
export function playSound(type = 'success') {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    
    // 根据类型选择声音
    switch (type) {
      case 'success':
        audio.src = chrome.runtime.getURL('sounds/success.mp3');
        break;
      case 'error':
        audio.src = chrome.runtime.getURL('sounds/error.mp3');
        break;
      case 'command':
        audio.src = chrome.runtime.getURL('sounds/command.mp3');
        break;
      default:
        reject(new Error('未知的声音类型'));
        return;
    }
    
    audio.onended = resolve;
    audio.onerror = reject;
    audio.play().catch(reject);
  });
}

// 综合反馈
export async function showFeedback(message, type = 'info', sound = false) {
  // 显示通知
  showNotification('语音控制', message);
  
  // 在当前页面显示提示
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: (msg, t) => {
        // 注入showPageAlert函数到页面
        const script = document.createElement('script');
        script.textContent = `
          ${showPageAlert.toString()}
          showPageAlert('${msg}', '${t}');
        `;
        document.body.appendChild(script);
        script.remove();
      },
      args: [message, type]
    });
  });
  
  // 播放声音
  if (sound) {
    try {
      await playSound(type);
    } catch (e) {
      console.error('播放声音失败:', e);
    }
  }
}