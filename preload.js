const { contextBridge, ipcRenderer } = require('electron');

if (location.protocol === 'file:') {
  // hanya untuk dashboard
  contextBridge.exposeInMainWorld('Dash', {
    send: (action, a, b, c) => ipcRenderer.send('dash', action, a, b, c),
    onState: f => ipcRenderer.on('state', (_e, s) => f(s))
  });
} else {
  // jembatan bot di halaman game
  contextBridge.exposeInMainWorld('AndroidBot', {
    report: j => ipcRenderer.send('report', j),
    nodraw: () => ipcRenderer.sendSync('nodraw')
  });
}
