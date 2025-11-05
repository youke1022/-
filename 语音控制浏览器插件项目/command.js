// 指令配置
const COMMAND_CONFIG = {
  navigation: [
    { pattern: /打开新标签/, action: 'new-tab', params: { url: 'about:blank' } },
    { pattern: /关闭标签/, action: 'close-tab' },
    { pattern: /前进/, action: 'forward' },
    { pattern: /后退/, action: 'back' },
    { pattern: /刷新/, action: 'reload' }
  ],
  media: [
    { pattern: /播放/, action: 'play-media' },
    { pattern: /暂停/, action: 'pause-media' },
    { pattern: /全屏播放/, action: 'fullscreen-media' },
    { pattern: /音量调大/, action: 'volume-up', params: { step: 0.1 } },
    { pattern: /音量调小/, action: 'volume-down', params: { step: 0.1 } },
    { pattern: /静音/, action: 'mute-media' }
  ],
  search: [
    { pattern: /搜索([^，。,；;]+)/, action: 'search', extractParam: true }
  ],
  tabManagement: [
    { pattern: /切换到第(\d+)个标签/, action: 'switch-tab', extractParam: true }
  ]
};

// 解析指令
export function parseCommand(text) {
  // 遍历所有指令类型
  for (const [category, commands] of Object.entries(COMMAND_CONFIG)) {
    for (const command of commands) {
      const match = text.match(command.pattern);
      if (match) {
        return {
          category,
          action: command.action,
          params: command.extractParam ? extractParams(command, match) : command.params || {}
        };
      }
    }
  }
  
  // 未匹配到指令
  return null;
}

// 提取参数
function extractParams(command, match) {
  // 移除第一个完整匹配
  const groups = match.slice(1);
  
  if (command.params) {
    // 如果有预设参数，合并提取的参数
    return { ...command.params, value: groups[0] };
  }
  
  // 直接返回提取的参数
  return { value: groups[0] };
}

// 执行指令
export async function executeCommand(command) {
  if (!command) return { success: false, message: '未识别的指令' };
  
  try {
    switch (command.action) {
      case 'new-tab':
        await chrome.tabs.create({ url: command.params.url });
        break;
        
      case 'close-tab':
        const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.tabs.remove(currentTab.id);
        break;
        
      case 'forward':
        await chrome.tabs.goForward();
        break;
        
      case 'back':
        await chrome.tabs.goBack();
        break;
        
      case 'reload':
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.tabs.reload(tab.id);
        break;
        
      case 'search':
        await chrome.tabs.create({ 
          url: `https://www.baidu.com/s?wd=${encodeURIComponent(command.params.value)}` 
        });
        break;
        
      default:
        // 发送到Offscreen处理
        chrome.runtime.sendMessage({
          type: 'execute-command',
          command: command.action,
          params: command.params
        });
    }
    
    return { success: true };
  } catch (error) {
    console.error('执行指令失败:', error);
    return { success: false, error: error.message };
  }
}