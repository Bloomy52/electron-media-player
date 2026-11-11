import { setupAboutDialog } from './about';
import './index.css';
import { setupPlayerMenus } from './interfaces/menus';
import { InterfaceController } from './interfaces/controller';
import { renderAlbums } from './library/album-view';
import { libraryEntries, albumEntries } from './library/presentation.cjs';
import { AudioEngine } from './audio/engine';
import { Visualizations } from './visualizations/legacy-engine';
import { setupVisualizationControls } from './visualizations/controls';
import { MusicLibrary } from './library/client';
import { setupLibraryManagement } from './library/management';
import { PlaybackQueue } from './library/queue.cjs';
import { setupMediaSession } from './audio/media-session';
import { formatTime } from './library/playlist.cjs';
import { DecoderClient } from './audio/decoder/client';

const $ = (id) => document.getElementById(id);
const playlist = new PlaybackQueue();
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
let catalogTracks = [];
let libraryPage = 0;
let queuePage = 0;
let loadSequence = 0;
let loading = false;
let queueSaveTimer;
let prefetchTimer;
let prefetchSequence = 0;
let management;
let initialized = false;
let libraryGroup = 'title';
const libraryGroups = {
  7: 'title',
  8: 'title',
  9: 'title',
  10: 'title',
  11: 'album',
  12: 'album',
};
let albumFilter = null;
let nowDisplay = 'visualization';
let listHidden = false;
let viewHistory = [];
let historyIndex = -1;
const status = (message, error = false) => {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
};
const engine = new AudioEngine(
  update,
  (message) => status(message, true),
  () => {
    if (advanceAvailable(1, true)) void loadCurrent();
    else {
      engine.pause();
      status('Playlist finished');
      saveQueue();
    }
  },
);
const visuals = new Visualizations($('visual'), engine);
const library = new MusicLibrary(
  metadataDecoder,
  () => {
    catalogTracks = [...library.records.values()];
    if (loadedTrack) {
      const record = library.records.get(loadedTrack.id);
      if (record) Object.assign(loadedTrack, record);
    }
    if (initialized) {
      render();
      management.refresh();
    }
  },
  status,
);
library.pinned = () => [engine.track?.id, engine.next?.track.id];
library.activeURLs = () => [
  engine.track?.url,
  engine.next?.track.url,
  ...[...engine.retiredNext.values()].map((next) => next.track.url),
];
function saveQueue() {
  if (!initialized) return;
  library.releaseUnused();
  clearTimeout(queueSaveTimer);
  queueSaveTimer = setTimeout(
    () =>
      window.musicLibrary
        .queue({
          ids: playlist.tracks.map((track) => track.id),
          index: playlist.index,
        })
        .catch((error) => status(error.message, true)),
    100,
  );
  engine.cancelNext();
  scheduleNext();
}
function savePlayback() {
  window.musicLibrary
    .playback({
      shuffle: playlist.shuffle,
      repeat: playlist.repeat,
      loopMode: engine.loopMode,
      equalizer: engine.equalizerValues,
      mediaKeys: $('media-keys').checked,
    })
    .catch((error) => status(error.message, true));
  engine.cancelNext();
  syncMediaKeys();
  scheduleNext();
}
function scheduleNext() {
  clearTimeout(prefetchTimer);
  const sequence = ++prefetchSequence;
  prefetchTimer = setTimeout(async () => {
    if (
      !initialized ||
      !engine.track ||
      engine.paused ||
      engine.failed ||
      engine.activeLoop ||
      (engine.loopMode === 'embedded' && engine.loopPending)
    )
      return;
    const index = playlist.plan(1, true);
    const next = playlist.tracks[index];
    if (!next || next.missing || next.error) {
      engine.cancelNext();
      return;
    }
    try {
      const track = await library.materialize(next);
      if (sequence !== prefetchSequence || engine.paused) return;
      await engine.prepareNext(track);
    } catch (error) {
      if (sequence === prefetchSequence)
        status(`Next track: ${error.message}`, true);
    }
  }, 100);
}
engine.addEventListener('loopchange', scheduleNext);
engine.addEventListener('playing', scheduleNext);
engine.addEventListener('play', scheduleNext);
engine.addEventListener('seeked', scheduleNext);
engine.addEventListener('pause', () => {
  ++prefetchSequence;
  clearTimeout(prefetchTimer);
});
engine.addEventListener('tracktransition', () => {
  const expected = playlist.plan(1, true);
  if (expected >= 0 && playlist.tracks[expected]?.id === engine.track.id)
    playlist.advance(1, true);
  else {
    const index = playlist.tracks.findIndex(
      (track) => track.id === engine.track.id,
    );
    if (index >= 0) playlist.select(index);
    else {
      const playing = engine.wantPlay;
      engine.clear();
      loadedTrack = null;
      if (playlist.current) void loadCurrent(playing);
      return;
    }
  }
  loadedTrack = engine.track;
  status(`Playing: ${loadedTrack.name} · gapless PCM transition`);
  render();
  saveQueue();
});

const nowArtwork = document.createElement('div');
nowArtwork.id = 'now-artwork';
nowArtwork.className = 'now-artwork';
nowArtwork.hidden = true;
const nowCover = document.createElement('div');
nowCover.className = 'album-cover';
nowCover.dataset.currentCover = '';
const nowDescription = document.createElement('p');
nowDescription.dataset.currentDescription = '';
nowArtwork.append(nowCover, nowDescription);
$('visual-stage').append(nowArtwork);
let lastVisualization;
function saveSettings() {
  try {
    localStorage.setItem(
      'wmp8-settings',
      JSON.stringify({
        generation,
        volume: engine.audio.volume,
        mode: visuals.mode,
        visualization: visuals.serialize(),
        presentation: { libraryGroups, nowDisplay, listHidden },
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
  for (const id of Object.keys(libraryGroups)) {
    const group = settings.presentation?.libraryGroups?.[id];
    if (['title', 'artist', 'album', 'genre'].includes(group))
      libraryGroups[id] = group;
  }
  libraryGroup = libraryGroups[generation] || 'title';
  nowDisplay =
    settings.presentation?.nowDisplay === 'artwork'
      ? 'artwork'
      : 'visualization';
  listHidden = settings.presentation?.listHidden === true;
  visuals.setGeneration(generation);
  visuals.restore(settings.visualization || { mode: settings.mode });
} catch {
  engine.audio.volume = 0.75;
  status('Saved settings were unreadable; defaults restored.');
}
$('volume').value = engine.audio.volume * 100;
const cleanupVisualControls = setupVisualizationControls(
  visuals,
  () => {
    const selected = `${visuals.mode}:${visuals.settings[visuals.mode]?.preset}`;
    if (nowDisplay === 'artwork' && selected !== lastVisualization)
      setNowDisplay('visualization');
    lastVisualization = selected;
    syncPresentation();
    saveSettings();
  },
  (message) => status(message, true),
);
const onVisualizationSelection = () => {
  if (['11', '12'].includes(generation) && nowDisplay === 'artwork')
    setNowDisplay('visualization');
};
visuals.addEventListener('selectionchange', onVisualizationSelection);
const interfaces = new InterfaceController(
  document.querySelector('.player'),
  (id) => {
    libraryGroups[generation] = libraryGroup;
    generation = id;
    libraryGroup = libraryGroups[id] || 'title';
    visuals.setGeneration(id);
    lastVisualization = `${visuals.mode}:${visuals.settings[visuals.mode]?.preset}`;
    viewHistory = [];
    historyIndex = -1;
    render();
    showView(activeView);
    saveSettings();
  },
);
function update() {
  const audio = engine.audio;
  updateArtwork();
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
  if (
    loadedTrack &&
    engine.track === loadedTrack &&
    duration &&
    loadedTrack.duration !== duration
  ) {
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
  for (const button of document.querySelectorAll(
    '.wmp11-transport-well > [data-command="stop"]',
  ))
    button.disabled = !playlist.current;
  for (const id of ['play', 'stop', 'previous', 'next'])
    $(id).disabled = !playlist.current;
}
function updateArtwork() {
  const url = loadedTrack?.artworkURL || '';
  for (const container of document.querySelectorAll('[data-current-cover]')) {
    if (container.dataset.url !== url) {
      container.dataset.url = url;
      if (url) {
        const image = document.createElement('img');
        image.src = url;
        image.alt = loadedTrack?.album || 'Album artwork';
        container.replaceChildren(image);
      } else {
        container.replaceChildren();
        if (container.classList.contains('album-cover'))
          container.textContent = '♫';
      }
    } else if (
      !url &&
      container.classList.contains('album-cover') &&
      !container.textContent
    )
      container.textContent = '♫';
  }
  for (const node of document.querySelectorAll('[data-current-description]'))
    node.textContent = loadedTrack
      ? [
          loadedTrack.title,
          loadedTrack.artist,
          loadedTrack.artworkURL ? '' : 'Album art unavailable',
        ]
          .filter(Boolean)
          .join(' · ')
      : 'Open music to see album art';
}
function setNowDisplay(value) {
  if (value === 'artwork' && !$('visual-menu').hidden)
    $('visual-menu-toggle').click();
  nowDisplay = value === 'artwork' ? 'artwork' : 'visualization';
  syncPresentation();
  saveSettings();
}
function syncPresentation() {
  const root = document.querySelector('.player');
  const art = ['11', '12'].includes(generation) && nowDisplay === 'artwork';
  root.dataset.nowDisplay = art ? 'artwork' : 'visualization';
  root.dataset.view = activeView;
  root.dataset.listHidden = String(
    ['10', '11', '12'].includes(generation) && listHidden,
  );
  nowArtwork.hidden = !art;
  const definition = visuals.definition;
  const preset =
    definition.presets.find(
      (p) => p.id === visuals.settings[visuals.mode]?.preset,
    )?.label || '';
  $('visual-label').textContent = art
    ? 'Album Art'
    : `${definition.label} · ${preset}`;
  $('visual-label').title = art
    ? 'Static album artwork display'
    : definition.category;
  visuals.setViewVisible(activeView === 'now' && !art);
  for (const button of document.querySelectorAll('[data-now-display]'))
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.nowDisplay === nowDisplay),
    );
  for (const button of document.querySelectorAll(
    '[data-command="toggle-list"]',
  ))
    button.setAttribute('aria-pressed', String(!listHidden));
  updateArtwork();
}
function rememberView() {
  const state = { view: activeView, group: libraryGroup, album: albumFilter };
  if (JSON.stringify(viewHistory[historyIndex]) !== JSON.stringify(state)) {
    viewHistory.splice(historyIndex + 1);
    viewHistory.push(state);
    historyIndex = viewHistory.length - 1;
  }
  syncHistory();
}
function syncHistory() {
  for (const button of document.querySelectorAll('[data-command="view-back"]'))
    button.disabled = historyIndex <= 0;
  for (const button of document.querySelectorAll(
    '[data-command="view-forward"]',
  ))
    button.disabled = historyIndex >= viewHistory.length - 1;
}
function traverseView(direction) {
  const index = historyIndex + direction;
  if (index < 0 || index >= viewHistory.length) return;
  historyIndex = index;
  const state = viewHistory[index];
  libraryGroup = state.group;
  albumFilter = state.album;
  showView(state.view, false);
  renderLibrary();
  syncHistory();
}
function selectLibraryGroup(group) {
  if (!['title', 'artist', 'album', 'genre'].includes(group)) return;
  libraryGroup = group;
  libraryPage = 0;
  if ($('catalog-group')) $('catalog-group').value = group;
  libraryGroups[generation] = group;
  albumFilter = null;
  showView('library');
  renderLibrary();
  saveSettings();
}
function trackRow(track, index, library = false) {
  const row = document.createElement('div');
  row.className = `track${(library ? track.id === playlist.current?.id : index === playlist.index) ? ' current' : ''}${track.missing ? ' missing' : ''}${track.error ? ' unreadable' : ''}${track.duplicateOf ? ' duplicate' : ''}`;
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
  button.title = `${track.location || track.name}${track.missing ? ' · Missing file' : ''}${track.error ? ' · ' + track.error : ''}${track.duplicateOf ? ' · Duplicate content' : ''} · Double-click to play`;
  button.addEventListener('dblclick', () => {
    if (library) playLibraryTrack(track);
    else {
      playlist.select(index);
      void loadCurrent();
    }
  });
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      if (library) playLibraryTrack(track);
      else {
        playlist.select(index);
        void loadCurrent();
      }
    }
  });
  row.append(button);
  if (library) {
    const add = document.createElement('button');
    add.className = 'remove';
    add.textContent = '+';
    add.setAttribute('aria-label', `Add ${track.title} to queue`);
    add.onclick = () => {
      playlist.add([track]);
      render();
      saveQueue();
    };
    row.append(add);
    void libraryArtwork(track);
  } else {
    for (const [label, direction] of [
      ['↑', -1],
      ['↓', 1],
    ]) {
      const move = document.createElement('button');
      move.className = 'queue-move';
      move.textContent = label;
      move.setAttribute(
        'aria-label',
        `Move ${track.title} ${direction < 0 ? 'up' : 'down'}`,
      );
      move.disabled =
        index + direction < 0 || index + direction >= playlist.tracks.length;
      move.onclick = () => {
        if (playlist.reorder(index, index + direction)) {
          engine.cancelNext();
          render();
          saveQueue();
        }
      };
      row.append(move);
    }
    const remove = document.createElement('button');
    remove.className = 'remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remove ${track.title}`);
    remove.onclick = () => {
      const wasLoaded = index === playlist.index;
      const playing = !engine.paused;
      playlist.remove(index);
      engine.cancelNext();
      if (wasLoaded) {
        ++loadSequence;
        engine.clear();
        loadedTrack = null;
        if (playlist.current) void loadCurrent(playing);
      }
      render();
      saveQueue();
    };
    row.append(remove);
  }
  return row;
}
function libraryArtwork(track) {
  return library.artwork(track);
}
function playLibraryTrack(track) {
  let index = playlist.tracks.findIndex((item) => item.id === track.id);
  if (index < 0) {
    playlist.add([track]);
    index = playlist.tracks.length - 1;
  }
  playlist.select(index);
  void loadCurrent();
}
function filteredEntries() {
  const filter = $('catalog-filter')?.value;
  return libraryEntries(
    catalogTracks,
    libraryQuery,
    libraryGroup,
    $('catalog-sort')?.value || libraryGroup,
    $('catalog-descending')?.checked,
  )
    .filter(
      ({ track }) =>
        !albumFilter ||
        libraryGroup !== 'album' ||
        JSON.stringify([
          track.artist || 'Unknown artist',
          track.album || 'Unknown album',
        ]) === albumFilter,
    )
    .filter(({ track }) =>
      filter === 'missing'
        ? track.missing
        : filter === 'duplicates'
          ? track.duplicateOf
          : filter === 'errors'
            ? track.error
            : true,
    );
}
function renderLibrary() {
  if (!management) return;
  $('library-list').classList.remove('album-grid');
  const intro = document.querySelector('.library-intro');
  if (intro) intro.hidden = catalogTracks.length > 0;
  const allEntries = filteredEntries();
  const albumGrid =
    ['11', '12'].includes(generation) &&
    libraryGroup === 'album' &&
    !albumFilter;
  const total = albumGrid ? albumEntries(allEntries).length : allEntries.length;
  const pageSize = albumGrid ? 60 : 150;
  libraryPage = Math.max(
    0,
    Math.min(libraryPage, Math.ceil(total / pageSize) - 1),
  );
  const entries = allEntries.slice(
    libraryPage * pageSize,
    (libraryPage + 1) * pageSize,
  );
  $('catalog-count').textContent =
    `${allEntries.length} tracks · ${library.indexing ? 'Indexing…' : library.roots.length + ' folders'}`;
  const pager = document.createElement('div');
  pager.className = 'library-page';
  if (total > pageSize) {
    const previous = document.createElement('button');
    previous.textContent = 'Previous page';
    previous.disabled = libraryPage === 0;
    const next = document.createElement('button');
    next.textContent = 'Next page';
    next.disabled = (libraryPage + 1) * pageSize >= total;
    previous.onclick = () => {
      libraryPage--;
      renderLibrary();
    };
    next.onclick = () => {
      libraryPage++;
      renderLibrary();
    };
    pager.append(
      previous,
      document.createTextNode(
        `Page ${libraryPage + 1} of ${Math.ceil(total / pageSize)}`,
      ),
      next,
    );
  }
  if (['11', '12'].includes(generation) && libraryGroup === 'album') {
    if (albumGrid) {
      for (const group of albumEntries(allEntries).slice(
        libraryPage * pageSize,
        (libraryPage + 1) * pageSize,
      )) {
        const covered = group.entries.find((entry) => entry.track.artworkMime);
        if (covered) void library.artwork(covered.track);
      }
    } else for (const { track } of entries) void library.artwork(track);
    const selected = renderAlbums($('library-list'), allEntries, albumFilter, {
      page: libraryPage,
      pageSize,
      open: (key) => {
        albumFilter = key;
        showView('library');
        renderLibrary();
      },
      play: (index) => {
        playLibraryTrack(catalogTracks[index]);
      },
      row: trackRow,
    });
    if (!selected) albumFilter = null;
    if (pager.childNodes.length) $('library-list').append(pager);
    syncLibraryControls(selected?.album);
    return;
  }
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
    empty.textContent = catalogTracks.length
      ? 'No matching tracks.'
      : 'Add local music to your Media Library.';
    rows.push(empty);
  }
  $('library-list').replaceChildren(heading, ...rows, pager);
  syncLibraryControls();
}
function syncLibraryControls(album) {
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
  const title =
    album ||
    { title: 'Songs', artist: 'Artists', album: 'Albums', genre: 'Genres' }[
      libraryGroup
    ];
  for (const node of document.querySelectorAll(
    '[data-library-heading],[data-library-breadcrumb]',
  ))
    node.textContent = title;
  const search = document.querySelector('[data-library-search]');
  if (search && search.value !== libraryQuery) search.value = libraryQuery;
  if ($('catalog-search')) $('catalog-search').value = libraryQuery;
  if ($('catalog-group')) $('catalog-group').value = libraryGroup;
}
function render() {
  queuePage = Math.max(
    0,
    Math.min(queuePage, Math.ceil(playlist.tracks.length / 150) - 1),
  );
  $('playlist').replaceChildren(
    ...playlist.tracks
      .slice(queuePage * 150, (queuePage + 1) * 150)
      .map((track, offset) => {
        const index = queuePage * 150 + offset;
        const li = document.createElement('li');
        li.append(trackRow(track, index));
        return li;
      }),
  );
  let queuePager = $('queue-pages');
  if (!queuePager) {
    queuePager = document.createElement('div');
    queuePager.id = 'queue-pages';
    queuePager.className = 'library-page';
    $('playlist').after(queuePager);
  }
  queuePager.replaceChildren();
  if (playlist.tracks.length > 150) {
    for (const [label, direction] of [
      ['◀', -1],
      ['▶', 1],
    ]) {
      const button = document.createElement('button');
      button.textContent = label;
      button.disabled =
        direction < 0
          ? queuePage === 0
          : (queuePage + 1) * 150 >= playlist.tracks.length;
      button.onclick = () => {
        queuePage += direction;
        render();
      };
      queuePager.append(button);
    }
    queuePager.append(document.createTextNode(`Page ${queuePage + 1}`));
  }
  renderLibrary();
  for (const select of document.querySelectorAll('[data-quickaccess]')) {
    select.replaceChildren(
      ...playlist.tracks
        .slice(
          Math.max(0, playlist.index - 250),
          Math.max(0, playlist.index - 250) + 500,
        )
        .map((track, offset) => {
          const index = Math.max(0, playlist.index - 250) + offset;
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
function advanceAvailable(direction, automatic) {
  for (let count = 0; count < playlist.tracks.length; count++) {
    const track = playlist.advance(direction, automatic);
    if (!track) return null;
    if (!track.missing && !track.error) return track;
  }
  return null;
}
async function loadCurrent(autoplay = true) {
  const record = playlist.current;
  if (!record) return;
  const sequence = ++loadSequence;
  loading = true;
  ++prefetchSequence;
  clearTimeout(prefetchTimer);
  engine.cancelNext();
  try {
    status(`Loading: ${record.name}`);
    const track = await library.materialize(record);
    if (sequence !== loadSequence) return;
    loading = false;
    loadedTrack = track;
    engine.load(track, autoplay);
    queuePage = Math.floor(playlist.index / 150);
    status(`Loaded: ${track.name}`);
    render();
    saveQueue();
  } catch (error) {
    if (sequence === loadSequence) {
      loading = false;
      engine.clear();
      loadedTrack = null;
      render();
      status(`${record.name}: ${error.message}`, true);
      void library.refresh();
      saveQueue();
    }
  }
}
function togglePlay() {
  if (loading) {
    ++loadSequence;
    loading = false;
    engine.clear();
    loadedTrack = null;
    status('Loading cancelled');
    render();
    return;
  }
  if (!loadedTrack && playlist.current) void loadCurrent();
  else if (engine.paused) void engine.play();
  else engine.pause();
}
async function addFiles(files) {
  try {
    const records = await library.add(files);
    const existing = new Set(playlist.tracks.map((track) => track.id));
    playlist.add(records.filter((track) => !existing.has(track.id)));
    catalogTracks = [...library.records.values()];
    if (!loadedTrack && playlist.current) await loadCurrent(false);
    else render();
    saveQueue();
    if (records.length)
      status(
        `Added ${records.length} library files. Metadata indexing continues in the background.`,
      );
  } catch (error) {
    status(`Could not add music: ${error.message}`, true);
  }
}
async function openFiles() {
  if (opening) return;
  opening = true;
  try {
    await addFiles();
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
  loading = false;
  ++loadSequence;
  ++prefetchSequence;
  clearTimeout(prefetchTimer);
  engine.stop();
  status('Stopped');
};
for (const [id, direction] of [
  ['previous', -1],
  ['next', 1],
])
  $(id).onclick = () => {
    if (advanceAvailable(direction, false)) loadCurrent();
  };
$('seek').oninput = () =>
  engine.seek((Number($('seek').value) / 1000) * engine.audio.duration);
$('volume').oninput = () => {
  engine.audio.volume = Number($('volume').value) / 100;
  saveSettings();
};
$('clear').onclick = () => {
  loading = false;
  ++loadSequence;
  ++prefetchSequence;
  clearTimeout(prefetchTimer);
  engine.clear();
  loadedTrack = null;
  playlist.tracks = [];
  playlist.index = -1;
  playlist.resetOrder();
  queuePage = 0;
  render();
  saveQueue();
  status('Queue cleared. Your library and saved playlists are unchanged.');
};
function showView(view, remember = true) {
  activeView = view;
  $('now-view').hidden = view !== 'now';
  syncPresentation();
  $('library-view').hidden = view !== 'library';
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.classList.toggle('selected', button.dataset.view === view);
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
    if (button.getAttribute('role') === 'tab')
      button.setAttribute(
        'aria-selected',
        String(button.dataset.view === view),
      );
  });
  if (remember) rememberView();
}
$('view-menu').onclick = () =>
  showView($('library-view').hidden ? 'library' : 'now');
$('help').onclick = () =>
  status(
    'Open audio files or drop them here. Double-click or press Enter on a track to play. × removes a track. Space toggles playback.',
  );
const playerRoot = document.querySelector('.player');
const playerMenus = setupPlayerMenus(playerRoot);
const closeMenus = () => playerMenus.close();
const aboutDialog = setupAboutDialog(() => generation, closeMenus, status);
const commands = {
  about: () => aboutDialog.open(),
  'playback-options': () => {
    management.playback.open = !management.playback.open;
  },
  'saved-playlists': () => {
    showView('library');
    document.querySelector('.saved-playlists').open = true;
    $('playlist-name').focus();
  },
  'music-library': () => selectLibraryGroup('album'),
  'view-back': () => traverseView(-1),
  'view-forward': () => traverseView(1),
  'toggle-list': () => {
    listHidden = !listHidden;
    syncPresentation();
    saveSettings();
  },
  'show-list': () => {
    listHidden = false;
    syncPresentation();
  },
  'classic-menus': () => {
    const menus = playerRoot.querySelector('.tabbed-classic-menus');
    if (!menus) return;
    menus.hidden = !menus.hidden;
    for (const button of playerRoot.querySelectorAll(
      '[data-command="classic-menus"]',
    ))
      button.setAttribute('aria-pressed', String(!menus.hidden));
  },
  visualizations: () => {
    setNowDisplay('visualization');
    showView('now');
    $('visual-menu-toggle').click();
  },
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
    setNowDisplay('visualization');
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
  if (button.dataset.libraryGroup)
    selectLibraryGroup(button.dataset.libraryGroup);
  if (button.dataset.nowDisplay) {
    setNowDisplay(button.dataset.nowDisplay);
    showView('now');
    closeMenus();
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
    libraryPage = 0;
    albumFilter = null;
    renderLibrary();
  }
});
playerRoot.addEventListener(
  'contextmenu',
  (event) => {
    if (
      generation !== '12' ||
      activeView !== 'now' ||
      !event.target.closest('#visual-stage')
    )
      return;
    event.preventDefault();
    // Handle this before the shared stage's visualization-only context menu.
    event.stopPropagation();
    closeMenus();
    const menu = playerRoot.querySelector('.wmp12-now-options details');
    menu.open = true;
    menu.querySelector('button').focus();
  },
  true,
);
document.addEventListener('keydown', (event) => {
  if (aboutDialog.isOpen()) return;
  if (event.key === 'Escape') playerMenus.close(true);
  if (
    event.ctrlKey &&
    event.key.toLowerCase() === 'm' &&
    ['10', '11', '12'].includes(generation)
  ) {
    event.preventDefault();
    commands['classic-menus']();
  }
  if (
    event.code === 'Space' &&
    !['INPUT', 'SELECT', 'BUTTON', 'TEXTAREA'].includes(
      document.activeElement.tagName,
    )
  ) {
    event.preventDefault();
    togglePlay();
  }
});
document.addEventListener('dragover', (event) => {
  event.preventDefault();
  if (aboutDialog.isOpen()) return;
  document.body.classList.add('dragging');
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('dragging');
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('dragging');
  if (aboutDialog.isOpen()) return;
  void addFiles([...event.dataTransfer.files]);
});
window.addEventListener('beforeunload', () => {
  unsubscribeOpen();
  removeMediaSession();
  removeMediaCommands();
  void window.playerFiles.mediaKeys(false);
  clearTimeout(queueSaveTimer);
  if (initialized)
    void window.musicLibrary.queue({
      ids: playlist.tracks.map((track) => track.id),
      index: playlist.index,
    });
  clearTimeout(prefetchTimer);
  library.destroy();
  interfaces.destroy();
  playerMenus.destroy();
  aboutDialog.destroy();
  cleanupVisualControls();
  visuals.removeEventListener('selectionchange', onVisualizationSelection);
  visuals.destroy();
  engine.destroy();
  metadataDecoder.destroy();
});
management = setupLibraryManagement({
  library,
  queue: playlist,
  engine,
  changed: (reset) => {
    if (reset) {
      libraryQuery = $('catalog-search').value;
      libraryGroup = $('catalog-group').value;
      libraryGroups[generation] = libraryGroup;
      saveSettings();
      libraryPage = 0;
      albumFilter = null;
    }
    renderLibrary();
  },
  report: status,
  play: () => {
    const tracks = filteredEntries()
      .map((entry) => entry.track)
      .filter((track) => !track.missing && !track.error);
    if (!tracks.length) return;
    engine.clear();
    loadedTrack = null;
    playlist.tracks = [];
    playlist.index = -1;
    playlist.resetOrder();
    playlist.add(tracks);
    void loadCurrent();
  },
  enqueue: () => {
    playlist.add(
      filteredEntries()
        .map((entry) => entry.track)
        .filter((track) => !track.missing && !track.error),
    );
    render();
    saveQueue();
  },
  loadPlaylist: async (id, append) => {
    const saved = library.playlists.find((item) => item.id === id);
    if (!saved) throw new Error('Select a saved playlist');
    const tracks = saved.ids
      .map((trackId) => library.records.get(trackId))
      .filter(Boolean);
    if (!append) {
      ++loadSequence;
      engine.clear();
      loadedTrack = null;
      playlist.tracks = [];
      playlist.index = -1;
      playlist.resetOrder();
      queuePage = 0;
    }
    playlist.add(tracks);
    render();
    saveQueue();
    status(`Loaded playlist: ${saved.name}`);
  },
  savePlayback,
});
interfaces.shared.management = management.panel;
interfaces.shared.playback = management.playback;
let previousMediaState;
async function syncMediaKeys() {
  const enabled = !!engine.track && $('media-keys').checked;
  if (previousMediaState === enabled) return;
  previousMediaState = enabled;
  try {
    const keys = await window.playerFiles.mediaKeys(enabled);
    $('media-key-status').textContent = enabled
      ? Object.values(keys).every(Boolean)
        ? 'System media keys registered.'
        : 'Some system media keys are unavailable. On macOS, Accessibility permission may be required; another app may own a key. OS media-session controls remain available where supported.'
      : 'System media keys released.';
  } catch (error) {
    status(`Media keys: ${error.message}`, true);
  }
}
const removeMediaCommands = window.playerFiles.onMediaCommand((command) => {
  if (command === 'toggle') togglePlay();
  else $(command).click();
});
for (const event of ['play', 'pause', 'loadedmetadata', 'emptied'])
  engine.addEventListener(event, syncMediaKeys);
const removeMediaSession = setupMediaSession(engine, {
  play: () => {
    if (!loadedTrack) void loadCurrent();
    else void engine.play();
  },
  previous: () => $('previous').click(),
  next: () => $('next').click(),
  stop: () => $('stop').click(),
  pause: () => {
    if (loading) togglePlay();
    else engine.pause();
  },
});
interfaces.activate(generation, false);
generation = interfaces.current;
libraryGroup = libraryGroups[generation];
lastVisualization = `${visuals.mode}:${visuals.settings[visuals.mode]?.preset}`;
showView(activeView);
render();

library
  .initialize()
  .then((snapshot) => {
    catalogTracks = [...library.records.values()];
    const ids = snapshot.queue?.ids || [];
    playlist.add(ids.map((id) => library.records.get(id)).filter(Boolean));
    if (
      Number.isInteger(snapshot.queue?.index) &&
      snapshot.queue.index >= 0 &&
      snapshot.queue.index < playlist.tracks.length
    )
      playlist.index = snapshot.queue.index;
    playlist.shuffle = snapshot.playback?.shuffle === true;
    playlist.repeat = ['off', 'one', 'all'].includes(snapshot.playback?.repeat)
      ? snapshot.playback.repeat
      : 'off';
    engine.setLoopMode(
      snapshot.playback?.loopMode === 'embedded' ? 'embedded' : 'off',
    );
    engine.setEqualizer(snapshot.playback?.equalizer);
    $('media-keys').checked = snapshot.playback?.mediaKeys !== false;
    initialized = true;
    management.refresh();
    render();
    if (playlist.current) void loadCurrent(false);
  })
  .catch((error) => {
    initialized = true;
    status(error.message, true);
  });
