import { contextBridge, ipcRenderer, webUtils } from 'electron';
contextBridge.exposeInMainWorld('playerFiles', {
  about: () => ipcRenderer.invoke('app:about'),
  onAboutRequest: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('app:about-request', listener);
    return () => ipcRenderer.removeListener('app:about-request', listener);
  },
  mediaKeys: (enabled) => ipcRenderer.invoke('media:enable', enabled),
  onMediaCommand: (callback) => {
    const listener = (_event, command) => {
      if (['toggle', 'next', 'previous', 'stop'].includes(command))
        callback(command);
    };
    ipcRenderer.on('media:command', listener);
    return () => ipcRenderer.removeListener('media:command', listener);
  },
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

contextBridge.exposeInMainWorld('playerWindow', {
  platform: process.platform,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  compact: (compact) => ipcRenderer.invoke('window:compact', compact),
  outlineChanged: () => ipcRenderer.invoke('window:outline-changed'),
  clickThrough: (value) => ipcRenderer.invoke('window:click-through', value),
  onPointer: (callback) => {
    const listener = (_event, { x, y }) => callback(x, y);
    ipcRenderer.on('window:pointer', listener);
    return () => ipcRenderer.removeListener('window:pointer', listener);
  },
  resizeStart: (edge) => ipcRenderer.invoke('window:resize-start', edge),
  resizeMove: () => ipcRenderer.invoke('window:resize-move'),
  resizeEnd: () => ipcRenderer.invoke('window:resize-end'),
});

contextBridge.exposeInMainWorld('musicLibrary', {
  snapshot: () => ipcRenderer.invoke('library:snapshot'),
  checkpoint: () => ipcRenderer.invoke('library:checkpoint'),
  files: () => ipcRenderer.invoke('library:files'),
  drop: (files) =>
    ipcRenderer.invoke(
      'library:drop',
      files.map((file) => webUtils.getPathForFile(file)).filter(Boolean),
    ),
  scan: (addFolder = false, force = false) =>
    ipcRenderer.invoke('library:scan', addFolder, force),
  cancel: () => ipcRenderer.invoke('library:cancel'),
  read: (id) => ipcRenderer.invoke('library:read', id),
  soundFont: (id) => ipcRenderer.invoke('library:sound-font', id),
  artwork: (id) => ipcRenderer.invoke('library:artwork', id),
  index: (id, metadata, artwork, modified) =>
    ipcRenderer.invoke('library:index', id, metadata, artwork, modified),
  queue: (queue) => ipcRenderer.invoke('library:queue', queue),
  playlist: (name, ids, id) =>
    ipcRenderer.invoke('library:playlist', name, ids, id),
  deletePlaylist: (id) => ipcRenderer.invoke('library:delete-playlist', id),
  playback: (settings) => ipcRenderer.invoke('library:playback', settings),
  onProgress: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('library:progress', listener);
    return () => ipcRenderer.removeListener('library:progress', listener);
  },
});
