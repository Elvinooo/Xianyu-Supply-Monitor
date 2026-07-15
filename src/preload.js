'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xianyuMonitor', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),
  start: (config) => ipcRenderer.invoke('monitor:start', config),
  stop: () => ipcRenderer.invoke('monitor:stop'),
  status: () => ipcRenderer.invoke('monitor:status'),
  clearSeen: () => ipcRenderer.invoke('seen:clear'),
  openLogin: () => ipcRenderer.invoke('monitor:open-login'),
  showMonitorWindow: () => ipcRenderer.invoke('monitor:show-window'),
  testNotify: (config) => ipcRenderer.invoke('notify:test', config),
  openExternal: (url) => ipcRenderer.invoke('open:external', url),
  onEvent: (callback) => {
    ipcRenderer.on('app:event', (_event, payload) => callback(payload));
  },
});
