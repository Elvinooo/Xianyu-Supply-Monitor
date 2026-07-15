'use strict';

const $ = (selector) => document.querySelector(selector);

const fields = {
  keywordsText: $('#keywordsText'),
  intervalSec: $('#intervalSec'),
  webhookMode: $('#webhookMode'),
  webhookUrl: $('#webhookUrl'),
  browserNotify: $('#browserNotify'),
  notifyOnFirstRun: $('#notifyOnFirstRun'),
  keepMonitorVisible: $('#keepMonitorVisible'),
  minPrice: $('#minPrice'),
  maxPrice: $('#maxPrice'),
  includeText: $('#includeText'),
  excludeText: $('#excludeText'),
  includeArea: $('#includeArea'),
  excludeArea: $('#excludeArea'),
};

function readForm() {
  return {
    keywordsText: fields.keywordsText.value,
    intervalSec: Number(fields.intervalSec.value || 60),
    webhookMode: fields.webhookMode.value,
    webhookUrl: fields.webhookUrl.value.trim(),
    browserNotify: fields.browserNotify.checked,
    notifyOnFirstRun: fields.notifyOnFirstRun.checked,
    keepMonitorVisible: fields.keepMonitorVisible.checked,
    minPrice: fields.minPrice.value,
    maxPrice: fields.maxPrice.value,
    includeText: fields.includeText.value,
    excludeText: fields.excludeText.value,
    includeArea: fields.includeArea.value,
    excludeArea: fields.excludeArea.value,
  };
}

function writeForm(config) {
  fields.keywordsText.value = config.keywordsText || '';
  fields.intervalSec.value = config.intervalSec || 60;
  fields.webhookMode.value = config.webhookMode || 'json';
  fields.webhookUrl.value = config.webhookUrl || '';
  fields.browserNotify.checked = config.browserNotify !== false;
  fields.notifyOnFirstRun.checked = Boolean(config.notifyOnFirstRun);
  fields.keepMonitorVisible.checked = Boolean(config.keepMonitorVisible);
  fields.minPrice.value = config.minPrice || '';
  fields.maxPrice.value = config.maxPrice || '';
  fields.includeText.value = config.includeText || '';
  fields.excludeText.value = config.excludeText || '';
  fields.includeArea.value = config.includeArea || '';
  fields.excludeArea.value = config.excludeArea || '';
  updateWebhookPlaceholder();
}

function updateWebhookPlaceholder() {
  const placeholders = {
    json: '填写完整 http/https Webhook URL',
    bark: '填写 Bark KEY，或 https://api.day.app/KEY',
    serverchan: '填写 Server 酱 SendKey，或完整推送 URL',
    xxtui: '填写息知/XXTui 完整推送 URL',
    telegram: '填写 botToken#chatId，或完整 sendMessage URL',
    dingtalk: '填写钉钉 access_token，或完整 Webhook；加签加 #secret=SECxxx',
  };
  fields.webhookUrl.placeholder = placeholders[fields.webhookMode.value] || '只用本机桌面通知可留空';
}

function setStatus(status) {
  const dot = $('#statusDot');
  const title = $('#statusTitle');
  const text = $('#statusText');
  dot.className = `dot ${status.running ? 'running' : 'stopped'}`;
  title.textContent = status.running ? '运行中' : '已停止';
  text.textContent = status.running
    ? `当前：${status.currentKeyword || '准备中'}｜上次新增：${status.lastFresh || 0}`
    : '等待开始监控';
}

function logLine(message, html = '') {
  const log = $('#log');
  const entry = document.createElement('div');
  entry.className = 'log-entry';
  entry.innerHTML = html || escapeHtml(message);
  log.prepend(entry);
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function renderEvent(event) {
  if (event.runtime) setStatus(event.runtime);
  if (event.type === 'scan') {
    logLine(`[${event.at}] ${event.message}`);
    for (const item of event.listings || []) {
      logLine('', `
        <div>[${escapeHtml(event.at)}] 新货源：${escapeHtml(item.keyword)}</div>
        <div>${escapeHtml(item.title)}</div>
        <div>${escapeHtml([item.price, item.area].filter(Boolean).join('｜'))}</div>
        <a href="#" data-url="${escapeHtml(item.url)}">${escapeHtml(item.url)}</a>
      `);
    }
    return;
  }
  logLine(`[${event.at}] ${event.message || event.type}`);
}

async function init() {
  const config = await window.xianyuMonitor.getConfig();
  writeForm(config);
  setStatus(await window.xianyuMonitor.status());
  logLine('欢迎。先点击“打开闲鱼登录窗口”登录账号，再回到这里配置关键词开始监控。');

  $('#saveBtn').addEventListener('click', async () => {
    await window.xianyuMonitor.saveConfig(readForm());
    logLine('配置已保存。');
  });

  fields.webhookMode.addEventListener('change', updateWebhookPlaceholder);

  $('#loginBtn').addEventListener('click', () => window.xianyuMonitor.openLogin());
  $('#showMonitorBtn').addEventListener('click', () => window.xianyuMonitor.showMonitorWindow());

  $('#startBtn').addEventListener('click', async () => {
    try {
      const status = await window.xianyuMonitor.start(readForm());
      setStatus(status);
    } catch (error) {
      logLine(`启动失败：${error.message || error}`);
    }
  });

  $('#stopBtn').addEventListener('click', async () => {
    setStatus(await window.xianyuMonitor.stop());
  });

  $('#testBtn').addEventListener('click', () => window.xianyuMonitor.testNotify(readForm()));

  $('#clearSeenBtn').addEventListener('click', async () => {
    if (!confirm('确认清空所有关键词的去重记录？')) return;
    await window.xianyuMonitor.clearSeen();
  });

  $('#log').addEventListener('click', (event) => {
    const link = event.target.closest('a[data-url]');
    if (!link) return;
    event.preventDefault();
    window.xianyuMonitor.openExternal(link.dataset.url);
  });

  window.xianyuMonitor.onEvent(renderEvent);
}

init();
