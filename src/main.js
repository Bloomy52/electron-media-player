import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  protocol,
  net,
} from 'electron';
import { pathToFileURL } from 'node:url';
import { rendererAsset } from './security.cjs';
import { extensions, acceptsFile } from './audio/formats.cjs';
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'wmp',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);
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
  mainWindow.loadURL(
    app.isPackaged
      ? 'wmp://app/main_window/index.html'
      : MAIN_WINDOW_WEBPACK_ENTRY,
  );
};
ipcMain.handle('audio:open', async (event) => {
  if (
    event.sender !== mainWindow?.webContents ||
    event.senderFrame !== event.sender.mainFrame
  )
    throw new Error('Invalid sender');
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio files', extensions }],
  });
  const files = [];
  for (const filePath of result.filePaths) {
    const name = path.basename(filePath);
    try {
      if (!acceptsFile(name)) throw new Error('Choose a supported audio file.');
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
  protocol.handle('wmp', async (request) => {
    try {
      const file = rendererAsset(
        path.resolve(__dirname, '../renderer'),
        request.url,
      );
      const response = await net.fetch(pathToFileURL(file).href);
      const headers = new Headers(response.headers);
      headers.set('Cross-Origin-Opener-Policy', 'same-origin');
      headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return new Response('Application asset not found', { status: 404 });
    }
  });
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
