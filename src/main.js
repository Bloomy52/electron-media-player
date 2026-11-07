import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import started from 'electron-squirrel-startup';

if (started) app.quit();
let mainWindow;
const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1060,
    height: 740,
    minWidth: 760,
    minHeight: 560,
    title: 'Windows Media Player Reimagined',
    backgroundColor: '#c5cee0',
    webPreferences: {
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);
};
ipcMain.handle('audio:open', async (event) => {
  if (event.sender !== mainWindow?.webContents)
    throw new Error('Invalid sender');
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'MP3 and WAV audio', extensions: ['mp3', 'wav'] }],
  });
  const files = [];
  for (const filePath of result.filePaths) {
    const name = path.basename(filePath);
    try {
      if (!/\.(mp3|wav)$/i.test(name))
        throw new Error('Choose an MP3 or WAV file.');
      if ((await stat(filePath)).size > 200 * 1024 * 1024)
        throw new Error('Files must be smaller than 200 MB.');
      files.push({ name, bytes: new Uint8Array(await readFile(filePath)) });
    } catch (error) {
      files.push({ name, error: error.message });
    }
  }
  return files;
});
app.whenReady().then(() => {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
      {
        label: 'File',
        submenu: [
          {
            label: 'Open…',
            accelerator: 'CmdOrCtrl+O',
            click: () => mainWindow?.webContents.send('audio:open-request'),
          },
          { role: 'close' },
        ],
      },
      {
        label: 'View',
        submenu: [
          { role: 'reload' },
          { role: 'toggleDevTools' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
        ],
      },
    ]),
  );
  createWindow();
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
