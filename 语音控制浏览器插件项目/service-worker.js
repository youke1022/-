let recognition = null;
let isListening = false;
let offscreenDocument = null;
let offscreenReady = false;
let isSpeechRecognitionSupported = false;

// 环境与API兼容性检查（增强版）
function checkEnvironmentCompatibility() {
  const result = {
    supported: true,
    errors: []
  };
  
  // 检查Service Worker环境
  if (typeof self === 'undefined') {
    result.supported = false;
    result.errors.push('不支持的执行环境：未检测到Service Worker全局对象');
    return result;
  }
  
  // 检查SpeechRecognition支持
  const SpeechRecognition = self.SpeechRecognition || self.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    result.supported = false;
    result.errors.push('当前浏览器不支持Web Speech API，请使用Chrome 25+或Edge 79+');
  } else {
    isSpeechRecognitionSupported = true;
  }
  
  // 检查必要的Chrome API支持
  if (!chrome.runtime || !chrome.runtime.sendMessage) {
    result.supported = false;
    result.errors.push('扩展API不可用，请检查扩展上下文');
  }
  
  // 检查Manifest版本兼容性
  try {
    const manifest = chrome.runtime.getManifest();
    if (manifest.manifest_version < 3) {
      result.errors.push('请使用Manifest V3及以上版本');
    }
  } catch (error) {
    result.errors.push('无法获取Manifest信息');
  }
  
  return result;
}

// 初始化语音识别（兼容增强版）
function initSpeechRecognition() {
  // 首先检查环境兼容性
  const compatibility = checkEnvironmentCompatibility();
  if (!compatibility.supported) {
    const errorMsg = '环境不兼容：\n' + compatibility.errors.join('\n');
    console.error(errorMsg);
    sendMessageToPopup({
      type: 'error',
      error: errorMsg,
      showNotification: true
    });
    return false;
  }
  
  try {
    const SpeechRecognition = self.SpeechRecognition || self.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    
    // 基础配置
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'zh-CN';
    
    // 事件处理函数
    recognition.onresult = handleRecognitionResult;
    recognition.onerror = handleRecognitionError;
    recognition.onend = handleRecognitionEnd;
    
    return true;
  } catch (error) {
    console.error('初始化语音识别失败:', error);
    sendMessageToPopup({
      type: 'error',
      error: `初始化语音识别失败: ${error.message}`,
      showNotification: true
    });
    return false;
  }
}

// 安全消息发送函数（Manifest V3兼容版）
async function sendMessageToTarget(message, targetType, maxRetries = 3) {
  // 首先检查API兼容性
  if (targetType === 'popup' && !chrome.runtime.sendMessage) {
    console.error('chrome.runtime.sendMessage API不可用');
    return null;
  }
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      if (targetType === 'popup') {
        // Manifest V3兼容的popup存在性检查
        try {
          // 使用runtime.sendMessage的特性：如果没有接收者会reject
          return await chrome.runtime.sendMessage(message);
        } catch (error) {
          // 捕获"没有接收者"错误
          if (error.message.includes('Could not establish connection')) {
            if (attempt === maxRetries) {
              console.error('Popup未打开或未就绪');
              // 不显示错误给用户，popup未打开是正常状态
              return null;
            }
          } else {
            throw error;
          }
        }
      } else if (targetType === 'offscreen') {
        if (!offscreenReady) {
          if (attempt === maxRetries) {
            console.error('Offscreen文档未就绪');
            sendMessageToPopup({
              type: 'error',
              error: '后台服务未就绪，请重试',
              showNotification: true
            });
            return null;
          }
          await new Promise(resolve => setTimeout(resolve, 100));
          continue;
        }
        return await chrome.runtime.sendMessageToOffscreenDocument(message);
      }
    } catch (error) {
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 100 * attempt));
        continue;
      }
      console.error(`消息发送失败（目标: ${targetType}）:`, error);
      
      // 针对特定错误的恢复逻辑
      if (error.message.includes('chrome.extension.getViews is not a function')) {
        console.error('检测到废弃API使用，请更新代码');
        sendMessageToPopup({
          type: 'error',
          error: '扩展需要更新以支持最新浏览器版本',
          showNotification: true
        });
      } else if (error.message.includes('Could not establish connection')) {
        if (targetType === 'offscreen') {
          console.log('尝试重建Offscreen文档...');
          offscreenDocument = null;
          offscreenReady = false;
          await createOffscreenDocument();
        }
      }
    }
  }
  return null;
}

// 创建Offscreen文档（增强错误处理）
async function createOffscreenDocument() {
  try {
    // 检查是否已有Offscreen文档
    const existingDocs = await chrome.offscreen.getDocuments();
    if (existingDocs.length > 0) {
      offscreenDocument = existingDocs[0];
      offscreenReady = true;
      return offscreenDocument;
    }
    
    // 创建新的Offscreen文档
    offscreenDocument = await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['DOM_SCRAPING', 'AUDIO_PLAYBACK'],
      justification: '需要访问DOM以控制页面元素和播放音频'
    });
    
    // 等待Offscreen文档就绪
    const readyPromise = new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error('Offscreen文档创建超时'));
      }, 3000);
      
      const listener = (message) => {
        if (message.type === 'offscreen-ready') {
          clearTimeout(timeoutId);
          chrome.runtime.onMessage.removeListener(listener);
          resolve();
        }
      };
      
      chrome.runtime.onMessage.addListener(listener);
    });
    
    await readyPromise;
    offscreenReady = true;
    return offscreenDocument;
  } catch (error) {
    console.error('创建Offscreen文档失败:', error);
    offscreenDocument = null;
    offscreenReady = false;
    
    // 向用户显示错误
    sendMessageToPopup({
      type: 'error',
      error: `后台服务初始化失败: ${error.message}`,
      showNotification: true
    });
    
    throw error;
  }
}

// 语音识别事件处理函数
function handleRecognitionResult(event) {
  const transcript = Array.from(event.results)
    .map(result => result[0].transcript)
    .join('');
    
  const isFinal = event.results[event.results.length - 1].isFinal;
  
  if (isFinal) {
    sendMessageToPopup({
      type: 'recognition-result',
      text: transcript.trim()
    });
    processCommand(transcript.trim());
  }
}

function handleRecognitionError(event) {
  console.error('语音识别错误:', event.error);
  let errorMsg = '';
  
  switch (event.error) {
    case 'not-allowed':
      errorMsg = '麦克风权限被拒绝，请在浏览器设置中启用';
      break;
    case 'no-speech':
      errorMsg = '未检测到语音输入';
      break;
    case 'audio-capture':
      errorMsg = '无法访问麦克风，请确保没有其他应用占用麦克风';
      break;
    default:
      errorMsg = `语音识别错误: ${event.error}`;
  }
  
  sendMessageToPopup({
    type: 'error',
    error: errorMsg,
    showNotification: true
  });
}

function handleRecognitionEnd() {
  if (isListening) {
    setTimeout(() => {
      try {
        recognition.start();
      } catch (error) {
        console.error('重启语音识别失败:', error);
        sendMessageToPopup({
          type: 'error',
          error: '语音识别已中断，请点击"开始聆听"重新启动',
          showNotification: true
        });
        isListening = false;
        // 更新存储状态
        chrome.storage.local.set({ isRecording: false });
      }
    }, 500);
  }
}

// 处理语音指令
async function processCommand(command) {
  try {
    await createOffscreenDocument();
    sendMessageToOffscreen({ type: 'play-sound' });
    
    // 指令处理逻辑
    if (command.includes('打开新标签')) {
      chrome.tabs.create({ url: 'about:blank' });
      sendMessageToPopup({ type: 'feedback', message: '已打开新标签' });
    } else if (command.includes('前进')) {
      chrome.tabs.goForward();
      sendMessageToPopup({ type: 'feedback', message: '已前进' });
    } else if (command.includes('后退')) {
      chrome.tabs.goBack();
      sendMessageToPopup({ type: 'feedback', message: '已后退' });
    } else if (command.includes('全屏播放')) {
      sendMessageToOffscreen({ type: 'execute-command', command: 'fullscreen' });
      sendMessageToPopup({ type: 'feedback', message: '已切换全屏' });
    } else if (command.includes('搜索')) {
      const keyword = command.replace(/搜索/, '').trim();
      chrome.tabs.create({ url: `https://www.baidu.com/s?wd=${encodeURIComponent(keyword)}` });
      sendMessageToPopup({ type: 'feedback', message: `已搜索: ${keyword}` });
    } else if (command.includes('音量调大')) {
      sendMessageToOffscreen({ type: 'execute-command', command: 'volume-up' });
      sendMessageToPopup({ type: 'feedback', message: '音量已调大' });
    } else if (command.includes('音量调小')) {
      sendMessageToOffscreen({ type: 'execute-command', command: 'volume-down' });
      sendMessageToPopup({ type: 'feedback', message: '音量已调小' });
    } else if (command.includes('静音')) {
      sendMessageToOffscreen({ type: 'execute-command', command: 'mute' });
      sendMessageToPopup({ type: 'feedback', message: '已静音' });
    }
  } catch (error) {
    console.error('处理指令失败:', error);
    sendMessageToPopup({
      type: 'error',
      error: `操作失败: ${error.message}`,
      showNotification: true
    });
  }
}

// 消息监听
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.command === 'start-recognition') {
    if (!isListening) {
      // 检查环境兼容性
      const compatibility = checkEnvironmentCompatibility();
      if (!compatibility.supported) {
        const errorMsg = '无法启动语音识别：\n' + compatibility.errors.join('\n');
        sendResponse({ status: 'error', error: errorMsg });
        return true;
      }
      
      isListening = true;
      if (!recognition) {
        if (!initSpeechRecognition()) {
          sendResponse({ status: 'error', error: '语音识别初始化失败' });
          isListening = false;
          return true;
        }
      }
      
      try {
        recognition.start();
        chrome.storage.local.set({ isRecording: true });
        sendResponse({ status: 'started' });
      } catch (error) {
        console.error('启动识别失败:', error);
        sendResponse({ status: 'error', error: error.message });
        isListening = false;
        chrome.storage.local.set({ isRecording: false });
      }
    }
  } else if (message.command === 'stop-recognition') {
    if (isListening && recognition) {
      isListening = false;
      recognition.stop();
      chrome.storage.local.set({ isRecording: false });
      sendResponse({ status: 'stopped' });
    }
  } else if (message.type === 'ping') {
    sendResponse({ status: 'connected', manifestVersion: 3 });
  }
  
  return true;
});

// 扩展安装初始化
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ isRecording: false, recognitionHistory: [] });
  
  // 检查Manifest版本
  const manifest = chrome.runtime.getManifest();
  if (manifest.manifest_version < 3) {
    console.warn('当前使用Manifest V2，建议升级到V3以获得最佳兼容性');
  }
});

// Offscreen就绪状态监听
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'offscreen-ready') {
    offscreenReady = true;
    console.log('Offscreen文档已就绪');
  }
});

// 工具函数：简化消息发送
function sendMessageToPopup(message) {
  return sendMessageToTarget(message, 'popup', 2);
}

function sendMessageToOffscreen(message) {
  return sendMessageToTarget(message, 'offscreen', 3);
}