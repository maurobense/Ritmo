const { contextBridge, ipcRenderer } = require('electron');
// Only the bundled Ritmo document receives a narrow bridge. No filesystem, shell or raw IPC is exposed.
if (location.origin === 'https://ritmou.netlify.app' && window === window.top) {
  contextBridge.exposeInMainWorld('ritmoDesktop', Object.freeze({
    version: '1.6.0',
    openSettings: () => ipcRenderer.invoke('desktop:open-settings'),
    testNotification: () => ipcRenderer.invoke('desktop:test'),
    scheduleRest: value => ipcRenderer.invoke('desktop:rest', {
      account: value?.account, workoutId: value?.workoutId, revision: value?.revision, endsAt: value?.endsAt
    })
  }));
}
