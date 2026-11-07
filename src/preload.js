import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('playerFiles', {
  open: () => ipcRenderer.invoke('audio:open'),
  onOpenRequest: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('audio:open-request', listener);
    return () => ipcRenderer.removeListener('audio:open-request', listener);
  },
});
