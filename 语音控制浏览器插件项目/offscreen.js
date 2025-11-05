const feedbackSound = document.getElementById('feedbackSound');

// 页面加载完成后通知Service Worker
window.addEventListener('load', () => {
  try {
    chrome.runtime.sendMessage({ type: 'offscreen-ready' });
  } catch (error) {
    console.error('发送就绪通知失败:', error);
    // 2秒后重试
    setTimeout(() => {
      try {
        chrome.runtime.sendMessage({ type: 'offscreen-ready' });
      } catch (e) {
        console.error('再次发送就绪通知失败:', e);
      }
    }, 2000);
  }
});

// 消息处理逻辑保持不变
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  try {
    switch (message.type) {
      case 'execute-command':
        executeCommand(message.command, message.params);
        sendResponse({ status: 'success' });
        break;
      case 'play-sound':
        playSound();
        sendResponse({ status: 'success' });
        break;
      default:
        sendResponse({ status: 'unknown command' });
    }
  } catch (error) {
    console.error('Offscreen消息处理错误:', error);
    sendResponse({ status: 'error', error: error.message });
  }
  return true;
});

// 其他函数保持不变...