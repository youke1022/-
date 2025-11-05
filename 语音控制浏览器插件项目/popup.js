// 添加环境兼容性检查
document.addEventListener('DOMContentLoaded', () => {
  // 检查环境兼容性
  chrome.runtime.sendMessage({ type: 'ping' })
    .then(response => {
      if (response.manifestVersion < 3) {
        showWarning('当前扩展使用旧版Manifest，建议升级到V3以获得最佳体验');
      }
    })
    .catch(error => {
      showError('无法连接到后台服务，请重新加载扩展');
    });
  
  // 其他初始化逻辑...
});

// 显示警告消息
function showWarning(message) {
  const resultElement = document.getElementById('result');
  resultElement.textContent = message;
  resultElement.style.color = '#FFA500';
  resultElement.style.fontWeight = 'bold';
}

// 显示错误消息
function showError(message) {
  const resultElement = document.getElementById('result');
  resultElement.textContent = message;
  resultElement.style.color = '#FF4444';
  resultElement.style.fontWeight = 'bold';
}