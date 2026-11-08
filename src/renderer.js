import './index.css';
import { InterfaceController } from './interfaces/controller';
import { libraryEntries } from './library/presentation.cjs';
import { AudioEngine } from './audio/engine';
import { Visualizations } from './visualizations/legacy-engine';
import { setupVisualizationControls } from './visualizations/controls';
import { Playlist, formatTime } from './library/playlist.cjs';
import { DecoderClient } from './audio/decoder/client';
import { acceptsFile, nativeMime } from './audio/formats.cjs';

const $ = (id) => document.getElementById(id);
const playlist = new Playlist();
const metadataDecoder = new DecoderClient();
const artworkImage = document.createElement('img');
artworkImage.id = 'track-artwork';
artworkImage.alt = 'Album artwork';
artworkImage.hidden = true;
document.getElementById('title').before(artworkImage);
let loadedTrack = null;
let opening = false;
let generation = '8';
let activeView = 'now';
let libraryQuery = '';
let libraryGroup = 'title';
const status = (message, error = false) => {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
};
const engine = new AudioEngine(
  update,
  (message) => status(message, true),
  () => {
    if (playlist.index < playlist.tracks.length - 1) {
      playlist.move(1);
      loadCurrent();
    } else {
      engine.stop();
      status('Playlist finished');
    }
  },
);
const visuals = new Visualizations($('visual'), engine);
function saveSettings() {
  try {
    localStorage.setItem(
      'wmp8-settings',
      JSON.stringify({
        generation,
        volume: engine.audio.volume,
        mode: visuals.mode,
        visualization: visuals.serialize(),
      }),
    );
  } catch {
    status('Settings could not be saved. Playback remains available.');
  }
}
try {
  const settings = JSON.parse(localStorage.getItem('wmp8-settings') || '{}');
  engine.audio.volume =
    typeof settings.volume === 'number' &&
    settings.volume >= 0 &&
    settings.volume <= 1
      ? settings.volume
      : 0.75;
  generation = settings.generation || '8';
  visuals.setGeneration(generation);
  visuals.restore(settings.visualization || { mode: settings.mode });
} catch {
  engine.audio.volume = 0.75;
  status('Saved settings were unreadable; defaults restored.');
}
$('volume').value = engine.audio.volume * 100;
const cleanupVisualControls = setupVisualizationControls(
  visuals,
  saveSettings,
  (message) => status(message, true),
);
const interfaces = new InterfaceController(
  document.querySelector('.player'),
  (id) => {
    generation = id;
    visuals.setGeneration(id);
    render();
    showView(activeView);
    saveSettings();
  },
);
function update() {
  const audio = engine.audio;
  artworkImage.hidden = !loadedTrack?.artworkURL;
  if (loadedTrack?.artworkURL) artworkImage.src = loadedTrack.artworkURL;
  else artworkImage.removeAttribute('src');
  $('title').title = loadedTrack
    ? [
        loadedTrack.codec,
        loadedTrack.container,
        `${loadedTrack.sampleRate} Hz`,
        `${loadedTrack.channels} channels`,
        loadedTrack.trackNumber ? `Track ${loadedTrack.trackNumber}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  if (loadedTrack && duration && loadedTrack.duration !== duration) {
    loadedTrack.duration = duration;
    renderLibrary();
  }
  $('elapsed').textContent = formatTime(audio.currentTime);
  $('duration').textContent = formatTime(duration);
  $('seek').disabled = !duration;
  $('seek').value = duration ? (audio.currentTime / duration) * 1000 : 0;
  $('play').textContent = audio.paused ? '▶' : 'Ⅱ';
  $('play').setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
  $('title').textContent = loadedTrack?.title || 'No track selected';
  $('details').textContent = loadedTrack
    ? [
        loadedTrack.artist,
        loadedTrack.album,
        audio.paused ? 'Stopped / Paused' : 'Playing',
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Ready';
  $('caption').textContent = loadedTrack
    ? loadedTrack.title
    : 'Open music to begin';
  for (const id of ['play', 'stop', 'previous', 'next'])
    $(id).disabled = !playlist.current;
}
function trackRow(track, index, library = false) {
  const row = document.createElement('div');
  row.className = `track${track === playlist.current ? ' current' : ''}`;
  const button = document.createElement('button');
  button.className = 'track-select';
  button.textContent = `${index + 1}. ${track.artist ? `${track.artist} — ` : ''}${track.title}`;
  if (library) {
    button.replaceChildren(
      ...[
        track.title,
        track.artist || 'Unknown artist',
        track.album || 'Unknown album',
        track.duration ? formatTime(track.duration) : '—',
      ].map((text) => {
        const cell = document.createElement('span');
        cell.textContent = text;
        return cell;
      }),
    );
    row.classList.add('library-track');
  }
  button.title = `${track.name} · Double-click to play`;
  button.addEventListener('dblclick', () => {
    playlist.select(index);
    loadCurrent();
  });
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      playlist.select(index);
      loadCurrent();
    }
  });
  const remove = document.createElement('button');
  remove.className = 'remove';
  remove.textContent = '×';
  remove.setAttribute('aria-label', `Remove ${track.title}`);
  remove.addEventListener('click', () => {
    const wasLoaded = track === loadedTrack;
    const playing = !engine.audio.paused;
    playlist.remove(index);
    if (wasLoaded) {
      engine.stop();
      loadedTrack = null;
      if (playlist.current) loadCurrent(playing);
      else {
        engine.clear();
      }
    }
    URL.revokeObjectURL(track.url);
    if (track.artworkURL) URL.revokeObjectURL(track.artworkURL);
    render();
  });
  row.append(button, remove);
  return row;
}
function renderLibrary() {
  if (generation === '8') {
    $('library-list').replaceChildren(
      ...playlist.tracks.map((track, index) => trackRow(track, index)),
    );
    return;
  }
  const entries = libraryEntries(
    playlist.tracks,
    generation === '9' ? libraryQuery : '',
    libraryGroup,
  );
  const heading = document.createElement('div');
  heading.className = 'library-columns';
  for (const label of ['Title', 'Artist', 'Album', 'Length']) {
    const cell = document.createElement('span');
    cell.textContent = label;
    heading.append(cell);
  }
  const rows = [];
  let previousGroup = null;
  for (const { track, index } of entries) {
    if (libraryGroup !== 'title') {
      const group = track[libraryGroup] || `Unknown ${libraryGroup}`;
      if (group !== previousGroup) {
        const title = document.createElement('div');
        title.className = 'library-group-heading';
        title.textContent = group;
        rows.push(title);
        previousGroup = group;
      }
    }
    rows.push(trackRow(track, index, true));
  }
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'library-empty';
    empty.textContent = playlist.tracks.length
      ? 'No matching tracks.'
      : 'Add local music to your Media Library.';
    rows.push(empty);
  }
  $('library-list').replaceChildren(heading, ...rows);
  for (const button of document.querySelectorAll('[data-library-group]')) {
    button.classList.toggle(
      'selected',
      button.dataset.libraryGroup === libraryGroup,
    );
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.libraryGroup === libraryGroup),
    );
  }
  const search = document.querySelector('[data-library-search]');
  if (search && search.value !== libraryQuery) search.value = libraryQuery;
}
function render() {
  $('playlist').replaceChildren(
    ...playlist.tracks.map((track, index) => {
      const li = document.createElement('li');
      li.append(trackRow(track, index));
      return li;
    }),
  );
  renderLibrary();
  for (const select of document.querySelectorAll('[data-quickaccess]')) {
    select.replaceChildren(
      ...playlist.tracks.map((track, index) => {
        const option = document.createElement('option');
        option.value = index;
        option.textContent = `${index + 1}. ${track.title}`;
        return option;
      }),
    );
    if (!playlist.tracks.length) {
      const option = document.createElement('option');
      option.textContent = 'Now Playing list';
      select.append(option);
    }
    select.value = playlist.index;
    select.disabled = !playlist.tracks.length;
  }
  $('empty').hidden = playlist.tracks.length > 0;
  $('count').textContent =
    `${playlist.tracks.length} track${playlist.tracks.length === 1 ? '' : 's'}`;
  $('clear').disabled = !playlist.tracks.length;
  syncMute();
  update();
}
function loadCurrent(autoplay = true) {
  if (!playlist.current) return;
  loadedTrack = playlist.current;
  engine.load(loadedTrack, autoplay);
  status(`Loaded: ${loadedTrack.name}`);
  render();
}
function togglePlay() {
  if (!loadedTrack && playlist.current) loadCurrent();
  else if (engine.audio.paused) void engine.play();
  else engine.pause();
}
async function addFiles(files) {
  const tracks = [];
  const errors = [];
  for (const file of files) {
    try {
      if (file.error) throw new Error(file.error);
      if (!acceptsFile(file.name))
        throw new Error('Choose a supported audio format.');
      if ((file.size ?? file.bytes?.byteLength ?? 0) > 200 * 1024 * 1024)
        throw new Error('Files must be smaller than 200 MB.');
      const source =
        file instanceof File ? file : new File([file.bytes], file.name);
      if (!source.size) throw new Error('The file is empty.');
      status(`Reading audio metadata: ${file.name}`);
      const { artwork, ...metadata } = await metadataDecoder.request('probe', {
        file: source,
      });
      const url = URL.createObjectURL(
        new Blob([source], {
          type:
            nativeMime(metadata).split(';')[0] || 'application/octet-stream',
        }),
      );
      const artworkURL = artwork
        ? URL.createObjectURL(new Blob([artwork.bytes], { type: artwork.mime }))
        : null;
      tracks.push({
        name: file.name,
        file: source,
        url,
        artworkURL,
        ...metadata,
      });
    } catch (error) {
      errors.push(`${file.name}: ${error.message}`);
    }
  }
  playlist.add(tracks);
  if (!loadedTrack && playlist.current) loadCurrent(false);
  else render();
  if (errors.length) status(errors.join(' | '), true);
  else if (tracks.length)
    status(
      `Added ${tracks.length} track${tracks.length === 1 ? '' : 's'}. Press Play to begin.`,
    );
}
async function openFiles() {
  if (opening) return;
  opening = true;
  try {
    await addFiles(await window.playerFiles.open());
  } catch (error) {
    status(`Could not open music: ${error.message}`, true);
  } finally {
    opening = false;
  }
}
$('open').onclick = openFiles;
$('library-open').onclick = openFiles;
const unsubscribeOpen = window.playerFiles.onOpenRequest(openFiles);
$('play').onclick = togglePlay;
$('play-menu').onclick = togglePlay;
$('stop').onclick = () => {
  engine.stop();
  status('Stopped');
};
for (const [id, direction] of [
  ['previous', -1],
  ['next', 1],
])
  $(id).onclick = () => {
    if (playlist.move(direction)) loadCurrent();
  };
$('seek').oninput = () =>
  engine.seek((Number($('seek').value) / 1000) * engine.audio.duration);
$('volume').oninput = () => {
  engine.audio.volume = Number($('volume').value) / 100;
  saveSettings();
};
$('clear').onclick = () => {
  engine.stop();
  engine.clear();
  loadedTrack = null;
  for (const track of playlist.tracks) {
    URL.revokeObjectURL(track.url);
    if (track.artworkURL) URL.revokeObjectURL(track.artworkURL);
  }
  playlist.tracks = [];
  playlist.index = -1;
  render();
  status('Playlist cleared');
};
function showView(view) {
  activeView = view;
  $('now-view').hidden = view !== 'now';
  visuals.setViewVisible(view === 'now');
  $('library-view').hidden = view !== 'library';
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.classList.toggle('selected', button.dataset.view === view);
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });
}
$('view-menu').onclick = () =>
  showView($('library-view').hidden ? 'library' : 'now');
$('help').onclick = () =>
  status(
    'Open audio files or drop them here. Double-click or press Enter on a track to play. × removes a track. Space toggles playback.',
  );
const playerRoot = document.querySelector('.player');
const closeMenus = () =>
  playerRoot
    .querySelectorAll('.historical-menubar details[open]')
    .forEach((menu) => {
      menu.open = false;
    });
const commands = {
  open: openFiles,
  play: togglePlay,
  stop: () => $('stop').click(),
  previous: () => $('previous').click(),
  next: () => $('next').click(),
  clear: () => $('clear').click(),
  rewind: () => engine.seek(engine.audio.currentTime - 5),
  forward: () => engine.seek(engine.audio.currentTime + 5),
  mute: () => {
    engine.audio.muted = !engine.audio.muted;
    syncMute();
  },
  fullscreen: () => {
    showView('now');
    $('fullscreen').click();
  },
  settings: () => {
    showView('now');
    $('visual-settings').open = true;
  },
  help: () =>
    status(
      'Open local audio files. Double-click or Enter plays a track. Player version changes the interface while your music keeps playing. Historical visualizations follow the selected player version. Settings offers optional packs and an unrestricted catalog.',
    ),
};
function syncMute() {
  for (const button of playerRoot.querySelectorAll('[data-command="mute"]')) {
    button.setAttribute('aria-pressed', String(engine.audio.muted));
    button.textContent = engine.audio.muted ? 'Unmute' : 'Mute';
  }
}
playerRoot.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.view) {
    showView(button.dataset.view);
    closeMenus();
  }
  if (button.dataset.libraryGroup) {
    libraryGroup = button.dataset.libraryGroup;
    renderLibrary();
  }
  if (
    button.dataset.command &&
    Object.hasOwn(commands, button.dataset.command)
  ) {
    commands[button.dataset.command]();
    closeMenus();
  }
});
playerRoot.addEventListener('change', (event) => {
  if (
    event.target.matches('[data-quickaccess]') &&
    playlist.select(Number(event.target.value))
  )
    loadCurrent();
});
playerRoot.addEventListener('input', (event) => {
  if (event.target.matches('[data-library-search]')) {
    libraryQuery = event.target.value;
    renderLibrary();
  }
});
const dismissMenus = (event) => {
  if (!event.target.closest('.historical-menubar')) closeMenus();
};
document.addEventListener('click', dismissMenus);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeMenus();
  if (
    event.code === 'Space' &&
    !['INPUT', 'SELECT', 'BUTTON'].includes(document.activeElement.tagName)
  ) {
    event.preventDefault();
    togglePlay();
  }
});
document.addEventListener('dragover', (event) => {
  event.preventDefault();
  document.body.classList.add('dragging');
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('dragging');
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('dragging');
  void addFiles([...event.dataTransfer.files]);
});
window.addEventListener('beforeunload', () => {
  unsubscribeOpen();
  interfaces.destroy();
  document.removeEventListener('click', dismissMenus);
  cleanupVisualControls();
  visuals.destroy();
  engine.destroy();
  metadataDecoder.destroy();
  for (const track of playlist.tracks) {
    URL.revokeObjectURL(track.url);
    if (track.artworkURL) URL.revokeObjectURL(track.artworkURL);
  }
});
interfaces.activate(generation, false);
generation = interfaces.current;
showView(activeView);
render();
