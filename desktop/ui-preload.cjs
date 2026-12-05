const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', Object.freeze({
  state: () => ipcRenderer.invoke('desktop:state'),
  settings: () => ipcRenderer.invoke('desktop:open-settings'),
  save: input => ipcRenderer.invoke('desktop:save', { enabled: input?.enabled, background: true, startup: input?.startup }),
  fullscreen: () => ipcRenderer.invoke('desktop:toggle-fullscreen'),
  navigate: action => ipcRenderer.invoke('desktop:dock-navigate',action),
  test: () => ipcRenderer.invoke('desktop:test'),
  windowsSettings: () => ipcRenderer.invoke('desktop:windows-settings'),
  taskbarSettings: () => ipcRenderer.invoke('desktop:taskbar-settings'),
  open: () => ipcRenderer.invoke('desktop:open-app'),
  changed: handler => { ipcRenderer.on('desktop:changed', (_, value) => handler(value)); }
}));
