export class SpeechRecognizer {
  constructor() {
    this.recognition = null;
    this.callbacks = {
      onResult: null,
      onError: null,
      onStart: null,
      onEnd: null
    };
    this.isWebSpeechSupported = false;
    this.init();
  }
  
  // 初始化
  init() {
    // 检测Web Speech API支持
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.isWebSpeechSupported = true;
      this.recognition = new SpeechRecognition();
      this.setupWebSpeechEvents();
    }
  }
  
  // 设置Web Speech事件监听
  setupWebSpeechEvents() {
    if (!this.recognition) return;
    
    this.recognition.onstart = () => {
      if (this.callbacks.onStart) this.callbacks.onStart();
    };
    
    this.recognition.onend = () => {
      if (this.callbacks.onEnd) this.callbacks.onEnd();
    };
    
    this.recognition.onresult = (event) => {
      if (this.callbacks.onResult) {
        const transcript = Array.from(event.results)
          .map(result => result[0].transcript)
          .join('');
          
        this.callbacks.onResult({
          text: transcript,
          isFinal: event.results[event.results.length - 1].isFinal
        });
      }
    };
    
    this.recognition.onerror = (event) => {
      if (this.callbacks.onError) {
        this.callbacks.onError(event.error);
      }
    };
  }
  
  // 开始识别
  start(options = {}) {
    if (!this.recognition) {
      if (this.callbacks.onError) {
        this.callbacks.onError('speech-not-supported');
      }
      return;
    }
    
    // 应用配置
    this.recognition.continuous = options.continuous !== undefined ? options.continuous : true;
    this.recognition.interimResults = options.interimResults !== undefined ? options.interimResults : true;
    this.recognition.lang = options.lang || 'zh-CN';
    
    try {
      this.recognition.start();
    } catch (e) {
      if (this.callbacks.onError) {
        this.callbacks.onError(e.message);
      }
    }
  }
  
  // 停止识别
  stop() {
    if (this.recognition && this.isWebSpeechSupported) {
      this.recognition.stop();
    }
  }
  
  // 设置回调函数
  on(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event] = callback;
    }
  }
  
  // 切换到百度API
  switchToBaiduAPI() {
    // 百度API实现逻辑
  }
}