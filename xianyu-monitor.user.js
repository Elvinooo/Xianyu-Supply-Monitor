// ==UserScript==
// @name         闲鱼新上架货源监控
// @namespace    https://github.com/xianyu-supply-monitor/xianyu-supply-monitor
// @version      0.1.0
// @description  监控闲鱼搜索页新上架货源，支持多关键词、去重、浏览器通知和 Webhook 推送。
// @author       xianyu-supply-monitor contributors
// @match        https://www.goofish.com/*
// @match        https://goofish.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      *
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const APP = 'xy_monitor';
  const SEARCH_API_MARKERS = [
    'mtop.taobao.idlemtopsearch',
    'idlemtopsearch',
    'pc.search',
  ];

  const defaults = {
    running: false,
    keywordsText: '',
    intervalSec: 60,
    switchDelaySec: 8,
    notifyOnFirstRun: false,
    browserNotify: true,
    webhookUrl: '',
    webhookMode: 'json',
    currentIndex: 0,
  };

  const memoryStore = new Map();

  function hasGM() {
    return typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
  }

  function read(key, fallback) {
    const fullKey = `${APP}.${key}`;
    try {
      if (hasGM()) return GM_getValue(fullKey, fallback);
      const raw = localStorage.getItem(fullKey);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (_) {
      return memoryStore.has(fullKey) ? memoryStore.get(fullKey) : fallback;
    }
  }

  function write(key, value) {
    const fullKey = `${APP}.${key}`;
    try {
      if (hasGM()) {
        GM_setValue(fullKey, value);
        return;
      }
      localStorage.setItem(fullKey, JSON.stringify(value));
    } catch (_) {
      memoryStore.set(fullKey, value);
    }
  }

  function settings() {
    return { ...defaults, ...(read('settings', {}) || {}) };
  }

  function saveSettings(next) {
    write('settings', { ...settings(), ...next });
  }

  function keywordsFrom(text) {
    return String(text || '')
      .split(/[\n,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function currentKeywordFromUrl() {
    const url = new URL(location.href);
    return (
      url.searchParams.get('q') ||
      url.searchParams.get('keyword') ||
      url.searchParams.get('searchKey') ||
      ''
    ).trim();
  }

  function searchUrl(keyword) {
    const url = new URL('https://www.goofish.com/search');
    url.searchParams.set('q', keyword);
    return url.toString();
  }

  function isSearchResponse(url) {
    return SEARCH_API_MARKERS.some((marker) => String(url || '').includes(marker));
  }

  function safeJson(text) {
    if (!text || typeof text !== 'string') return null;
    try {
      return JSON.parse(text);
    } catch (_) {
      const firstBrace = text.indexOf('{');
      const lastBrace = text.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        try {
          return JSON.parse(text.slice(firstBrace, lastBrace + 1));
        } catch (_) {
          return null;
        }
      }
      return null;
    }
  }

  function walk(value, visit, path = []) {
    if (!value || typeof value !== 'object') return;
    visit(value, path);
    if (Array.isArray(value)) {
      value.forEach((child, index) => walk(child, visit, path.concat(index)));
      return;
    }
    Object.keys(value).forEach((key) => walk(value[key], visit, path.concat(key)));
  }

  function getByPath(root, path) {
    return path.reduce((node, key) => (node == null ? node : node[key]), root);
  }

  function findFirstString(obj, keyMatcher) {
    let found = '';
    walk(obj, (node) => {
      if (found || !node || typeof node !== 'object' || Array.isArray(node)) return;
      for (const [key, value] of Object.entries(node)) {
        if (typeof value === 'string' && keyMatcher(key) && value.trim()) {
          found = value.trim();
          return;
        }
      }
    });
    return found;
  }

  function findFirstNumberLike(obj, keyMatcher) {
    let found = '';
    walk(obj, (node) => {
      if (found || !node || typeof node !== 'object' || Array.isArray(node)) return;
      for (const [key, value] of Object.entries(node)) {
        if (!keyMatcher(key)) continue;
        if (typeof value === 'string' && value.trim()) {
          found = value.trim();
          return;
        }
        if (typeof value === 'number') {
          found = String(value);
          return;
        }
      }
    });
    return found;
  }

  function flattenText(obj) {
    const parts = [];
    walk(obj, (node) => {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return;
      for (const value of Object.values(node)) {
        if (typeof value === 'string') {
          const clean = value.replace(/\s+/g, ' ').trim();
          if (clean && clean.length <= 140) parts.push(clean);
        }
      }
    });
    return [...new Set(parts)];
  }

  function normalizeListing(raw, keyword) {
    const id =
      findFirstNumberLike(raw, (key) => /^(itemId|item_id|itemID|id|item_id_str|itemid)$/i.test(key)) ||
      findFirstNumberLike(raw?.clickParam?.args || raw?.clickParam || {}, (key) => /^(id|itemId)$/i.test(key));

    if (!id || String(id).length < 5) return null;

    const title =
      findFirstString(raw, (key) => /^(title|name|itemTitle|subject|desc|description)$/i.test(key)) ||
      flattenText(raw).find((text) => keyword && text.includes(keyword)) ||
      flattenText(raw).find((text) => /[\u4e00-\u9fa5A-Za-z0-9]/.test(text)) ||
      '闲鱼新货源';

    const price = findFirstNumberLike(raw, (key) => /price|soldPrice|currentPrice|amount/i.test(key));
    const area = findFirstString(raw, (key) => /area|location|city|district|place/i.test(key));
    const image = findFirstString(raw, (key) => /pic|image|img|cover/i.test(key));
    const url = `https://www.goofish.com/item?id=${encodeURIComponent(id)}`;

    return {
      id: String(id),
      keyword,
      title: title.replace(/\s+/g, ' ').slice(0, 120),
      price: price ? String(price).replace(/\s+/g, ' ').slice(0, 40) : '',
      area: area ? area.replace(/\s+/g, ' ').slice(0, 40) : '',
      image,
      url,
      raw,
    };
  }

  function extractListings(payload, keyword) {
    const arrays = [];
    walk(payload, (node, path) => {
      if (!Array.isArray(node) || node.length === 0) return;
      const last = String(path[path.length - 1] || '');
      if (/result|item|list|data|card/i.test(last) || node.some((entry) => entry && typeof entry === 'object')) {
        arrays.push(node);
      }
    });

    const seen = new Set();
    const listings = [];
    for (const arr of arrays) {
      for (const entry of arr) {
        if (!entry || typeof entry !== 'object') continue;
        const candidates = [entry, entry.data, entry.item, entry.cardData].filter(Boolean);
        for (const candidate of candidates) {
          const listing = normalizeListing(candidate, keyword);
          if (!listing || seen.has(listing.id)) continue;
          seen.add(listing.id);
          listings.push(listing);
        }
      }
    }
    return listings;
  }

  function seenKey(keyword) {
    return `seen.${keyword}`;
  }

  function readSeen(keyword) {
    const value = read(seenKey(keyword), {});
    return value && typeof value === 'object' ? value : {};
  }

  function writeSeen(keyword, ids) {
    const entries = Object.entries(ids)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 800);
    write(seenKey(keyword), Object.fromEntries(entries));
  }

  async function notifyListing(item) {
    const conf = settings();
    const title = `闲鱼新货源：${item.keyword}`;
    const body = [
      item.title,
      item.price ? `价格：${item.price}` : '',
      item.area ? `地区：${item.area}` : '',
      item.url,
    ].filter(Boolean).join('\n');

    if (conf.browserNotify) {
      try {
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission === 'granted') {
          const n = new Notification(title, {
            body,
            icon: item.image || undefined,
          });
          n.onclick = () => window.open(item.url, '_blank');
        }
      } catch (err) {
        console.warn('[闲鱼监控] 浏览器通知失败', err);
      }
    }

    if (conf.webhookUrl) {
      sendWebhook(conf.webhookMode, conf.webhookUrl, { title, body, item });
    }
  }

  function gmRequest(options) {
    if (typeof GM_xmlhttpRequest === 'function') {
      GM_xmlhttpRequest(options);
      return;
    }
    fetch(options.url, {
      method: options.method || 'GET',
      headers: options.headers,
      body: options.data,
      mode: 'no-cors',
    }).catch((err) => console.warn('[闲鱼监控] Webhook 推送失败', err));
  }

  function sendWebhook(mode, url, message) {
    try {
      if (mode === 'bark') {
        const base = url.replace(/\/$/, '');
        const barkUrl = `${base}/${encodeURIComponent(message.title)}/${encodeURIComponent(message.body)}?url=${encodeURIComponent(message.item.url)}`;
        gmRequest({ method: 'GET', url: barkUrl });
        return;
      }

      if (mode === 'serverchan') {
        gmRequest({
          method: 'POST',
          url,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          data: `title=${encodeURIComponent(message.title)}&desp=${encodeURIComponent(message.body)}`,
        });
        return;
      }

      if (mode === 'xxtui') {
        gmRequest({
          method: 'POST',
          url,
          headers: { 'Content-Type': 'application/json;charset=UTF-8' },
          data: JSON.stringify({
            title: message.title,
            content: message.body,
            url: message.item.url,
          }),
        });
        return;
      }

      gmRequest({
        method: 'POST',
        url,
        headers: { 'Content-Type': 'application/json;charset=UTF-8' },
        data: JSON.stringify(message),
      });
    } catch (err) {
      console.warn('[闲鱼监控] Webhook 推送失败', err);
    }
  }

  function handlePayload(payload) {
    const conf = settings();
    if (!conf.running) return;

    const keyword = currentKeywordFromUrl() || keywordsFrom(conf.keywordsText)[conf.currentIndex] || '';
    if (!keyword) return;

    const listings = extractListings(payload, keyword);
    if (!listings.length) return;

    const seen = readSeen(keyword);
    const isFirstRun = Object.keys(seen).length === 0;
    const now = Date.now();
    const fresh = [];

    for (const item of listings) {
      if (!seen[item.id]) fresh.push(item);
      seen[item.id] = now;
    }

    writeSeen(keyword, seen);
    write('lastStatus', {
      at: new Date().toLocaleString(),
      keyword,
      count: listings.length,
      fresh: isFirstRun && !conf.notifyOnFirstRun ? 0 : fresh.length,
    });
    renderStatus();

    if (isFirstRun && !conf.notifyOnFirstRun) {
      console.info(`[闲鱼监控] ${keyword} 首次扫描建立基线：${listings.length} 条`);
      return;
    }

    fresh.slice(0, 20).forEach((item) => notifyListing(item));
  }

  function patchNetwork() {
    const originalFetch = window.fetch;
    if (typeof originalFetch === 'function') {
      window.fetch = async function patchedFetch(...args) {
        const response = await originalFetch.apply(this, args);
        try {
          const requestUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url;
          if (isSearchResponse(requestUrl || response.url)) {
            response.clone().text().then((text) => {
              const payload = safeJson(text);
              if (payload) handlePayload(payload);
            });
          }
        } catch (_) {}
        return response;
      };
    }

    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function patchedOpen(method, url, ...rest) {
      this.__xyMonitorUrl = url;
      return originalOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function patchedSend(...args) {
      this.addEventListener('load', function onLoad() {
        try {
          if (!isSearchResponse(this.__xyMonitorUrl || this.responseURL)) return;
          const text = typeof this.responseText === 'string' ? this.responseText : '';
          const payload = safeJson(text);
          if (payload) handlePayload(payload);
        } catch (_) {}
      });
      return originalSend.apply(this, args);
    };
  }

  function clickLatestSort() {
    const labels = ['最新', '最新发布', '新上架', '发布时间'];
    const nodes = [...document.querySelectorAll('button,a,span,div')];
    const target = nodes.find((node) => labels.includes(node.textContent?.trim()));
    if (target) target.click();
  }

  function scheduleNextKeyword() {
    const conf = settings();
    const keywords = keywordsFrom(conf.keywordsText);
    if (!conf.running || keywords.length <= 1) return;

    window.clearTimeout(window.__xyMonitorSwitchTimer);
    window.__xyMonitorSwitchTimer = window.setTimeout(() => {
      const latest = settings();
      if (!latest.running) return;
      const nextIndex = (Number(latest.currentIndex || 0) + 1) % keywords.length;
      saveSettings({ currentIndex: nextIndex });
      location.href = searchUrl(keywords[nextIndex]);
    }, Math.max(3, Number(conf.intervalSec || defaults.intervalSec)) * 1000);
  }

  function ensureRunningOnKeyword() {
    const conf = settings();
    const keywords = keywordsFrom(conf.keywordsText);
    if (!conf.running || !keywords.length) return;

    const index = Math.min(Number(conf.currentIndex || 0), keywords.length - 1);
    const target = keywords[index];
    const current = currentKeywordFromUrl();

    if (!location.pathname.includes('/search') || (target && current !== target)) {
      location.href = searchUrl(target);
      return;
    }

    setTimeout(clickLatestSort, 1500);
    setTimeout(scheduleNextKeyword, Math.max(3, Number(conf.switchDelaySec || defaults.switchDelaySec)) * 1000);
  }

  function clearSeenAll() {
    keywordsFrom(settings().keywordsText).forEach((keyword) => write(seenKey(keyword), {}));
    write('lastStatus', null);
    renderStatus();
  }

  function renderPanel() {
    if (document.getElementById('xy-monitor-panel')) return;

    const style = document.createElement('style');
    style.textContent = `
      #xy-monitor-panel {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 2147483647;
        width: 310px;
        padding: 12px;
        border-radius: 14px;
        background: rgba(24, 24, 27, 0.94);
        color: #fff;
        box-shadow: 0 12px 34px rgba(0, 0, 0, .28);
        font-size: 13px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      #xy-monitor-panel textarea,
      #xy-monitor-panel input,
      #xy-monitor-panel select {
        box-sizing: border-box;
        width: 100%;
        margin: 6px 0;
        border: 1px solid rgba(255,255,255,.2);
        border-radius: 8px;
        padding: 7px 8px;
        background: rgba(255,255,255,.08);
        color: #fff;
        outline: none;
      }
      #xy-monitor-panel textarea { min-height: 70px; resize: vertical; }
      #xy-monitor-panel button {
        cursor: pointer;
        margin: 4px 4px 0 0;
        border: 0;
        border-radius: 999px;
        padding: 7px 11px;
        color: #111827;
        background: #facc15;
      }
      #xy-monitor-panel button.secondary { background: #e5e7eb; }
      #xy-monitor-panel label { display: flex; gap: 6px; align-items: center; margin-top: 4px; }
      #xy-monitor-panel label input { width: auto; margin: 0; }
      #xy-monitor-panel small { color: rgba(255,255,255,.72); line-height: 1.45; display: block; }
      #xy-monitor-status { margin-top: 8px; color: #bbf7d0; }
    `;
    document.documentElement.appendChild(style);

    const conf = settings();
    const panel = document.createElement('div');
    panel.id = 'xy-monitor-panel';
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong>闲鱼新上架监控</strong>
        <span id="xy-monitor-running" style="color:${conf.running ? '#86efac' : '#fca5a5'}">${conf.running ? '运行中' : '已停止'}</span>
      </div>
      <small>关键词每行一个；首次扫描默认只建立基线，之后才通知新增。</small>
      <textarea id="xy-monitor-keywords" placeholder="例如：\niPhone 15 Pro\n索尼 A7C2\n露营车">${escapeHtml(conf.keywordsText)}</textarea>
      <input id="xy-monitor-interval" type="number" min="15" step="5" value="${Number(conf.intervalSec || defaults.intervalSec)}" placeholder="轮询间隔秒数" />
      <select id="xy-monitor-webhook-mode">
        <option value="json">通用 JSON Webhook</option>
        <option value="bark">Bark</option>
        <option value="serverchan">Server酱</option>
        <option value="xxtui">息知/XXTui</option>
      </select>
      <input id="xy-monitor-webhook-url" value="${escapeAttr(conf.webhookUrl || '')}" placeholder="可选：Webhook / Bark / Server酱 URL" />
      <label><input id="xy-monitor-browser" type="checkbox" ${conf.browserNotify ? 'checked' : ''}/>浏览器桌面通知</label>
      <label><input id="xy-monitor-first" type="checkbox" ${conf.notifyOnFirstRun ? 'checked' : ''}/>首次扫描也通知</label>
      <div>
        <button id="xy-monitor-save">保存</button>
        <button id="xy-monitor-toggle">${conf.running ? '停止' : '开始'}</button>
        <button class="secondary" id="xy-monitor-test">测试通知</button>
        <button class="secondary" id="xy-monitor-clear">清空去重</button>
      </div>
      <div id="xy-monitor-status"></div>
    `;
    document.body.appendChild(panel);

    const modeSelect = document.getElementById('xy-monitor-webhook-mode');
    modeSelect.value = conf.webhookMode || 'json';

    document.getElementById('xy-monitor-save').addEventListener('click', () => {
      saveFromPanel(false);
      renderStatus();
    });

    document.getElementById('xy-monitor-toggle').addEventListener('click', () => {
      const nextRunning = !settings().running;
      saveFromPanel(nextRunning);
      if (nextRunning) {
        saveSettings({ currentIndex: 0 });
        ensureRunningOnKeyword();
      } else {
        location.reload();
      }
    });

    document.getElementById('xy-monitor-test').addEventListener('click', () => {
      saveFromPanel(settings().running);
      notifyListing({
        id: 'test',
        keyword: '测试关键词',
        title: '这是一条测试推送',
        price: '¥123',
        area: '测试地区',
        url: location.href,
      });
    });

    document.getElementById('xy-monitor-clear').addEventListener('click', () => {
      if (confirm('确认清空当前关键词的去重记录？下次扫描可能重新建立基线或推送。')) clearSeenAll();
    });

    renderStatus();
  }

  function saveFromPanel(running) {
    saveSettings({
      running,
      keywordsText: document.getElementById('xy-monitor-keywords').value,
      intervalSec: Math.max(15, Number(document.getElementById('xy-monitor-interval').value || defaults.intervalSec)),
      webhookMode: document.getElementById('xy-monitor-webhook-mode').value,
      webhookUrl: document.getElementById('xy-monitor-webhook-url').value.trim(),
      browserNotify: document.getElementById('xy-monitor-browser').checked,
      notifyOnFirstRun: document.getElementById('xy-monitor-first').checked,
    });
  }

  function renderStatus() {
    const statusEl = document.getElementById('xy-monitor-status');
    const runningEl = document.getElementById('xy-monitor-running');
    if (!statusEl) return;
    const conf = settings();
    const last = read('lastStatus', null);
    if (runningEl) {
      runningEl.textContent = conf.running ? '运行中' : '已停止';
      runningEl.style.color = conf.running ? '#86efac' : '#fca5a5';
    }
    statusEl.textContent = last
      ? `最近：${last.at}｜${last.keyword}｜扫描 ${last.count} 条｜新增 ${last.fresh} 条`
      : '尚未扫描到搜索结果。';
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

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, '&#96;');
  }

  patchNetwork();

  window.addEventListener('DOMContentLoaded', () => {
    renderPanel();
    ensureRunningOnKeyword();
  });
})();
