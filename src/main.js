import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  protocol,
  net,
  globalShortcut,
  screen,
} from 'electron';
import { pathToFileURL } from 'node:url';
import { rendererAsset } from './security.cjs';
import {
  windowSizes,
  startingSize,
  resizeEdges,
  resizedBounds,
  recentered,
  pointWithin,
} from './window-bounds.cjs';
import { extensions } from './audio/formats.cjs';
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
import { LibraryStore } from './library/store.cjs';
import { readSoundFont } from './audio/soundfont-files.cjs';
import { realpath } from 'node:fs/promises';
import { readSelectedAudio } from './audio/local-files.cjs';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import metadata from '../package.json';

if (started) app.quit();
const primaryInstance = app.requestSingleInstanceLock();
if (!primaryInstance) app.quit();
// Automated checks run in a window that can't be seen, heard, focused or clicked,
// so the computer stays usable. It works only alongside the debugging port.
const quiet =
  app.commandLine.hasSwitch('quiet-window') &&
  app.commandLine.hasSwitch('remote-debugging-port');
if (quiet && process.platform === 'darwin')
  app.setActivationPolicy('accessory');
let mainWindow;
let library;
let libraryReady;
let libraryOpened = false;
const trusted = (event) => {
  if (
    event.sender !== mainWindow?.webContents ||
    event.senderFrame !== event.sender.mainFrame
  )
    throw new Error('Invalid sender');
};
ipcMain.handle('app:about', (event) => {
  trusted(event);
  return {
    name: app.getName(),
    version: app.getVersion(),
    description: metadata.description,
    author: metadata.author.name,
    license: metadata.license,
    copyright: metadata.copyright,
    electron: process.versions.electron,
    chromium: process.versions.chrome,
    node: process.versions.node,
  };
});
function libraryHandler(channel, operation) {
  ipcMain.handle(`library:${channel}`, async (event, ...args) => {
    trusted(event);
    await libraryReady;
    return operation(...args);
  });
}
const mediaAccelerators = {
  MediaPlayPause: 'toggle',
  MediaNextTrack: 'next',
  MediaPreviousTrack: 'previous',
  MediaStop: 'stop',
};
let mediaEnabled = false;
let windowSize = 'full';
let shownSize = 'full';
const rememberedSizes = {};
let resizing = null;
let pointerTimer = null;
let clickThrough = false;
function windowHandler(channel, operation) {
  ipcMain.handle(`window:${channel}`, (event, ...args) => {
    trusted(event);
    return operation(...args);
  });
}
windowHandler('minimize', () => mainWindow.minimize());
windowHandler('close', () => mainWindow.close());
windowHandler('maximize', () => {
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
// Version 12 shows Now Playing in a smaller window with its own remembered size.
windowHandler('compact', (compact) => {
  if (typeof compact !== 'boolean') throw new Error('Invalid window size');
  const next = compact ? 'compact' : 'full';
  if (next === windowSize) return;
  windowSize = next;
  resizing = null;
  // Read the outgoing size before the new minimum can stretch it.
  if (shownSize !== next) {
    const { width, height } = mainWindow.getNormalBounds();
    rememberedSizes[shownSize] = { width, height };
  }
  const { minimum } = windowSizes[next];
  mainWindow.setMinimumSize(minimum.width, minimum.height);
  applyWindowSize();
});
// A view chosen while the window is maximized gets its own size once it is restored.
function applyWindowSize() {
  if (
    shownSize === windowSize ||
    mainWindow.isMaximized() ||
    mainWindow.isFullScreen()
  )
    return;
  shownSize = windowSize;
  const bounds = mainWindow.getNormalBounds();
  const { workArea } = screen.getDisplayMatching(bounds);
  mainWindow.setBounds(
    recentered(
      bounds,
      rememberedSizes[windowSize] ||
        startingSize(windowSizes[windowSize], workArea),
      workArea,
    ),
  );
}
// macOS caches a transparent window's shadow, so refresh it for the new outline.
windowHandler('outline-changed', () => {
  if (process.platform === 'darwin') mainWindow.invalidateShadow();
});
windowHandler('resize-start', (edge) => {
  if (!resizeEdges.includes(edge)) throw new Error('Invalid window edge');
  resizing =
    mainWindow.isMaximized() || mainWindow.isFullScreen()
      ? null
      : {
          edge,
          bounds: mainWindow.getBounds(),
          cursor: screen.getCursorScreenPoint(),
        };
});
windowHandler('resize-move', () => {
  if (!resizing) return;
  const cursor = screen.getCursorScreenPoint();
  mainWindow.setBounds(
    resizedBounds(
      resizing.bounds,
      resizing.edge,
      cursor.x - resizing.cursor.x,
      cursor.y - resizing.cursor.y,
      windowSizes[windowSize].minimum,
    ),
  );
});
windowHandler('resize-end', () => {
  resizing = null;
});
// Clicks on the see-through parts of the window belong to whatever is behind it.
// The page knows its own shape, so it answers for each new pointer position.
windowHandler('click-through', (value) => {
  if (typeof value !== 'boolean') throw new Error('Invalid click-through');
  if (value === clickThrough) return;
  clickThrough = value;
  mainWindow.setIgnoreMouseEvents(quiet || value);
});
// The cursor is polled because a window that ignores the mouse isn't told about it.
let lastPointer = '';
function watchPointer() {
  lastPointer = '';
  clearInterval(pointerTimer);
  pointerTimer = setInterval(() => {
    if (resizing || !mainWindow.isVisible() || mainWindow.isMinimized()) return;
    const cursor = screen.getCursorScreenPoint();
    const point = pointWithin(mainWindow.getContentBounds(), cursor);
    const key = point ? `${point.x},${point.y}` : '';
    if (key === lastPointer) return;
    lastPointer = key;
    if (point) mainWindow.webContents.send('window:pointer', point);
  }, 40);
}
ipcMain.handle('media:enable', (event, enabled) => {
  trusted(event);
  if (typeof enabled !== 'boolean')
    throw new Error('Invalid media key setting');
  if (enabled !== mediaEnabled) {
    for (const [key, command] of Object.entries(mediaAccelerators)) {
      if (enabled)
        globalShortcut.register(key, () => {
          if (!mainWindow?.isDestroyed())
            mainWindow.webContents.send('media:command', command);
        });
      else globalShortcut.unregister(key);
    }
    mediaEnabled = enabled;
  }
  return Object.fromEntries(
    Object.keys(mediaAccelerators).map((key) => [
      key,
      globalShortcut.isRegistered(key),
    ]),
  );
});
app.on('will-quit', () => globalShortcut.unregisterAll());
let quitting = false;
app.on('before-quit', (event) => {
  if (quitting || !libraryOpened) return;
  event.preventDefault();
  library.cancelled = true;
  library
    .save()
    .then(() => {
      quitting = true;
      app.quit();
    })
    .catch((error) =>
      dialog.showErrorBox('Library could not be saved', error.message),
    );
});
libraryHandler('checkpoint', () => library.save());
libraryHandler('snapshot', () => library.snapshot());
libraryHandler('read', (id) => library.read(id));
libraryHandler('sound-font', (id) => library.soundFont(id));
libraryHandler('artwork', (id) => library.artwork(id));
libraryHandler('index', (id, metadata, artwork, modified) =>
  library.index(id, metadata, artwork, modified),
);
libraryHandler('queue', (queue) => library.saveQueue(queue));
libraryHandler('playlist', (name, ids, id) =>
  library.savePlaylist(name, ids, id),
);
libraryHandler('delete-playlist', (id) => library.deletePlaylist(id));
libraryHandler('playback', (settings) => library.playback(settings));
libraryHandler('cancel', () => {
  if (library.scanning) library.cancelled = true;
});
libraryHandler('files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio files', extensions }],
  });
  return library.addFiles(result.filePaths);
});
libraryHandler('drop', (files) => {
  if (
    !Array.isArray(files) ||
    files.length > 10000 ||
    files.some((file) => typeof file !== 'string' || !path.isAbsolute(file))
  )
    throw new Error('Invalid dropped files');
  return library.addFiles(files);
});
libraryHandler('scan', async (addFolder, force) => {
  if (typeof addFolder !== 'boolean' || typeof force !== 'boolean')
    throw new Error('Invalid scan options');
  if (library.scanning) throw new Error('A scan is already running');
  if (addFolder) {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'multiSelections'],
    });
    if (result.canceled) return { cancelled: true, found: 0, errors: [] };
    for (const folder of result.filePaths) {
      const canonical = await realpath(folder);
      if (!library.data.roots.includes(canonical))
        library.data.roots.push(canonical);
    }
  }
  return library.scan(library.data.roots, force, (data) => {
    if (!mainWindow?.isDestroyed())
      mainWindow.webContents.send('library:progress', data);
  });
});
const createWindow = () => {
  mainWindow = new BrowserWindow({
    ...startingSize(windowSizes.full, screen.getPrimaryDisplay().workAreaSize),
    minWidth: windowSizes.full.minimum.width,
    minHeight: windowSizes.full.minimum.height,
    title: 'Electron Media Player',
    // Every interface draws its own frame, and version 8 isn't a rectangle.
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    roundedCorners: false,
    ...(quiet && { show: false, focusable: false, opacity: 0 }),
    webPreferences: {
      backgroundThrottling: !quiet,
      disableHtmlFullscreenWindowResize: quiet,
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  windowSize = 'full';
  shownSize = 'full';
  delete rememberedSizes.full;
  delete rememberedSizes.compact;
  resizing = null;
  clickThrough = false;
  if (quiet) {
    mainWindow.setIgnoreMouseEvents(true);
    mainWindow.webContents.setAudioMuted(true);
    mainWindow.showInactive();
  }
  watchPointer();
  // A reloaded page has forgotten the pointer, so send it again even if it hasn't moved.
  mainWindow.webContents.on('did-finish-load', () => {
    lastPointer = '';
  });
  mainWindow.on('closed', () => {
    clearInterval(pointerTimer);
    globalShortcut.unregisterAll();
    mediaEnabled = false;
  });
  const notifyVisibility = () => {
    if (!mainWindow?.isDestroyed())
      mainWindow.webContents.send(
        'visualization:visibility',
        mainWindow.isVisible() && !mainWindow.isMinimized(),
      );
  };
  for (const event of ['unmaximize', 'leave-full-screen'])
    mainWindow.on(event, applyWindowSize);
  for (const event of ['minimize', 'restore', 'show', 'hide'])
    mainWindow.on(event, notifyVisibility);
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.loadURL(
    app.isPackaged
      ? 'wmp://app/main_window/index.html'
      : MAIN_WINDOW_WEBPACK_ENTRY,
  );
};
// Native menu actions remain available after the last macOS window is closed.
const pendingAboutRequests = new WeakSet();
function showPlayerAbout() {
  if (!mainWindow || mainWindow.isDestroyed()) createWindow();
  const window = mainWindow;
  if (window.isMinimized()) window.restore();
  if (quiet) window.showInactive();
  else {
    window.show();
    window.focus();
  }
  const contents = window.webContents;
  const send = () => {
    pendingAboutRequests.delete(contents);
    if (!window.isDestroyed() && !contents.isDestroyed())
      contents.send('app:about-request');
  };
  if (contents.isLoadingMainFrame()) {
    if (!pendingAboutRequests.has(contents)) {
      pendingAboutRequests.add(contents);
      contents.once('did-finish-load', send);
    }
  } else send();
}
ipcMain.handle('visualization:visible', (event) => {
  if (
    event.sender !== mainWindow?.webContents ||
    event.senderFrame !== event.sender.mainFrame
  )
    throw new Error('Invalid sender');
  return mainWindow.isVisible() && !mainWindow.isMinimized();
});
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
  return readSelectedAudio(result.filePaths);
});
async function chooseDefaultSoundFont() {
  try {
    await libraryReady;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose Default MIDI SoundFont',
      properties: ['openFile'],
      filters: [{ name: 'SoundFont 2', extensions: ['sf2'] }],
    });
    if (result.canceled || !result.filePaths.length) return;
    const file = await realpath(result.filePaths[0]);
    await readSoundFont(file, true);
    await library.setDefaultSoundFont(file);
  } catch (error) {
    dialog.showErrorBox('SoundFont could not be selected', error.message);
  }
}

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  } else if (app.isReady()) createWindow();
});
app.whenReady().then(() => {
  if (!primaryInstance) return;
  library = new LibraryStore(
    path.join(app.getPath('userData'), 'music-library'),
  );
  libraryReady = library.open().then(() => {
    libraryOpened = true;
  });
  libraryReady.catch((error) => console.error(error.message));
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
  // Retain Electron's standard macOS items, replacing only its native About role.
  const macAppItems =
    process.platform === 'darwin'
      ? Menu.buildFromTemplate([
          { role: 'appMenu' },
        ]).items[0].submenu.items.map((item) =>
          item.role === 'about'
            ? { id: 'about-player', label: item.label, click: showPlayerAbout }
            : item,
        )
      : null;
  const applicationMenu = Menu.buildFromTemplate([
    ...(macAppItems
      ? [{ role: 'appMenu', submenu: Menu.buildFromTemplate(macAppItems) }]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Open…',
          accelerator: 'CmdOrCtrl+O',
          click: () => mainWindow?.webContents.send('audio:open-request'),
        },
        {
          label: 'Choose Default MIDI SoundFont…',
          click: chooseDefaultSoundFont,
        },
        { role: 'close' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About Electron Media Player',
          click: showPlayerAbout,
        },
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
  ]);
  Menu.setApplicationMenu(applicationMenu);
  // The packaged app has its own icon; npm start would show Electron's.
  if (process.platform === 'darwin' && !app.isPackaged)
    app.dock.setIcon(path.join(app.getAppPath(), 'assets', 'icon.png'));
  createWindow();
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
