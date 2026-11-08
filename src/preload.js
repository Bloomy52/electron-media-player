import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('playerFiles', {
  visualizationVisible: () => ipcRenderer.invoke('visualization:visible'),
  onVisualizationVisibility: (callback) => {
    const listener = (_event, visible) => callback(visible === true);
    ipcRenderer.on('visualization:visibility', listener);
    return () =>
      ipcRenderer.removeListener('visualization:visibility', listener);
  },
  open: () => ipcRenderer.invoke('audio:open'),
  onOpenRequest: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('audio:open-request', listener);
    return () => ipcRenderer.removeListener('audio:open-request', listener);
  },
});
