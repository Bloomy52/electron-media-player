import './index.css';
import { InterfaceController } from './interfaces/controller';
import { AudioEngine } from './audio/engine';
import { Visualizations } from './visualizations/engine';
import { setupVisualizationControls } from './visualizations/controls';
import { Playlist, formatTime } from './library/playlist.cjs';
import { readMetadata } from './audio/metadata.cjs';

const $ = (id) => document.getElementById(id);
const playlist = new Playlist();
let loadedTrack = null;
let opening = false;
let generation = '8';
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
  visuals.restore(settings.visualization || { mode: settings.mode });
  generation = settings.generation || '8';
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
    saveSettings();
  },
);
interfaces.activate(generation, false);
generation = interfaces.current;
function update() {
  const audio = engine.audio;
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  if (loadedTrack && duration) loadedTrack.duration = duration;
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
function trackRow(track, index) {
  const row = document.createElement('div');
  row.className = `track${track === playlist.current ? ' current' : ''}`;
  const button = document.createElement('button');
  button.className = 'track-select';
  button.textContent = `${index + 1}. ${track.artist ? `${track.artist} — ` : ''}${track.title}`;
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
        engine.audio.removeAttribute('src');
        engine.audio.load();
      }
    }
    URL.revokeObjectURL(track.url);
    render();
  });
  row.append(button, remove);
  return row;
}
function render() {
  $('playlist').replaceChildren(
    ...playlist.tracks.map((track, index) => {
      const li = document.createElement('li');
      li.append(trackRow(track, index));
      return li;
    }),
  );
  $('library-list').replaceChildren(...playlist.tracks.map(trackRow));
  $('empty').hidden = playlist.tracks.length > 0;
  $('count').textContent =
    `${playlist.tracks.length} track${playlist.tracks.length === 1 ? '' : 's'}`;
  $('clear').disabled = !playlist.tracks.length;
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
      if (!/\.(mp3|wav)$/i.test(file.name))
        throw new Error('Only MP3 and WAV files are supported.');
      if ((file.size ?? file.bytes?.byteLength ?? 0) > 200 * 1024 * 1024)
        throw new Error('Files must be smaller than 200 MB.');
      const bytes =
        file.bytes instanceof Uint8Array
          ? file.bytes
          : new Uint8Array(await file.arrayBuffer());
      if (!bytes.length) throw new Error('The file is empty.');
      const metadata = readMetadata(file.name, bytes);
      const url = URL.createObjectURL(
        new Blob([bytes], {
          type: /\.mp3$/i.test(file.name) ? 'audio/mpeg' : 'audio/wav',
        }),
      );
      tracks.push({ name: file.name, url, ...metadata });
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
  engine.audio.removeAttribute('src');
  engine.audio.load();
  loadedTrack = null;
  for (const track of playlist.tracks) URL.revokeObjectURL(track.url);
  playlist.tracks = [];
  playlist.index = -1;
  render();
  status('Playlist cleared');
};
function showView(view) {
  $('now-view').hidden = view !== 'now';
  $('library-view').hidden = view !== 'library';
  document
    .querySelectorAll('[data-view]')
    .forEach((button) =>
      button.classList.toggle('selected', button.dataset.view === view),
    );
}
document
  .querySelectorAll('[data-view]')
  .forEach((button) => (button.onclick = () => showView(button.dataset.view)));
$('view-menu').onclick = () =>
  showView($('library-view').hidden ? 'library' : 'now');
$('help').onclick = () =>
  status(
    'Open MP3/WAV files or drop them here. Double-click or press Enter on a track to play. × removes a track. Space toggles playback.',
  );
document.addEventListener('keydown', (event) => {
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
  cleanupVisualControls();
  visuals.destroy();
  engine.destroy();
  for (const track of playlist.tracks) URL.revokeObjectURL(track.url);
});
render();
