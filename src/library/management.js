import { frequencies } from '../audio/equalizer.cjs';
export function setupLibraryManagement({
  library,
  queue,
  engine,
  changed,
  report,
  play,
  enqueue,
  loadPlaylist,
  savePlayback,
}) {
  const panel = document.createElement('div');
  panel.className = 'library-management';
  panel.id = 'library-management';
  panel.innerHTML = `<div class="library-actions"><button id="library-folder">Add music folder…</button><button id="library-refresh">Refresh</button><button id="library-rescan">Rescan metadata</button><button id="library-cancel">Cancel scan</button></div>
  <div class="library-actions"><label>Search <input id="catalog-search" type="search" placeholder="Title, artist, album, genre"></label><label>Organize <select id="catalog-group"><option value="title">Songs</option><option value="artist">Artists</option><option value="album">Albums</option><option value="genre">Genres</option></select></label><label>Sort <select id="catalog-sort"><option value="title">Title</option><option value="artist">Artist</option><option value="album">Album / track</option><option value="genre">Genre</option><option value="duration">Duration</option><option value="name">Filename</option></select></label><label><input id="catalog-descending" type="checkbox"> Descending</label><label>Show <select id="catalog-filter"><option value="all">All files</option><option value="duplicates">Duplicate copies</option><option value="missing">Missing files</option><option value="errors">Unreadable files</option></select></label></div>
  <div class="library-actions"><button id="catalog-play">Play displayed music</button><button id="catalog-enqueue">Add displayed music to queue</button><span id="catalog-count" role="status"></span></div>
  <details class="saved-playlists"><summary>Saved playlists</summary><div class="library-actions"><label>Name <input id="playlist-name" maxlength="100"></label><button id="playlist-save">Save queue as new playlist</button><select id="saved-playlists" aria-label="Saved playlists"></select><button id="playlist-load">Replace queue</button><button id="playlist-append">Append to queue</button><button id="playlist-update">Update selected from queue</button><button id="playlist-delete">Delete selected playlist</button></div></details>`;
  const playback = document.createElement('details');
  playback.id = 'playback-options';
  playback.className = 'playback-options';
  playback.innerHTML = `<summary>Playback options</summary><div class="playback-panel"><label><input id="shuffle" type="checkbox"> Shuffle</label><label>Repeat <select id="repeat"><option value="off">Off</option><option value="embedded">Embedded loop</option><option value="one">Repeat track</option><option value="all">All tracks</option></select></label><label><input id="media-keys" type="checkbox" checked> Use system media keys</label><p id="loop-status" role="status"></p><p id="media-key-status"></p><p>PCM tracks prebuffer the next queue item for gapless transitions when ready. Native transitions depend on Chromium and the file.</p><details><summary>Equalizer</summary><p>Ten bands, ±12 dB. Automatic headroom reduces boost clipping. Flat restores unity gain. Historical analysis uses the original PCM before EQ; timing stays synchronized.</p><div class="equalizer-bands" id="equalizer-bands"></div><button id="equalizer-reset">Flat equalizer</button></details></div>`;
  const $ = (id) => document.getElementById(id);
  const attempt = (action) => async () => {
    try {
      await action();
    } catch (error) {
      report(error.message, true);
    }
  };
  let busy = false;
  const scan = (add) =>
    attempt(async () => {
      if (busy) return;
      busy = true;
      setBusy(true);
      try {
        await library.scan(add, false);
      } finally {
        busy = false;
        setBusy(false);
        changed();
      }
    });
  const setBusy = (value) => {
    for (const id of ['library-folder', 'library-refresh', 'library-rescan'])
      $(id).disabled = value;
  };
  panel.querySelector('#library-folder').onclick = scan(true);
  panel.querySelector('#library-refresh').onclick = scan(false);
  panel.querySelector('#library-rescan').onclick = attempt(async () => {
    if (busy) return;
    busy = true;
    setBusy(true);
    try {
      await library.scan(false, true);
    } finally {
      busy = false;
      setBusy(false);
      changed();
    }
  });
  panel.querySelector('#library-cancel').onclick = attempt(() =>
    library.cancel(),
  );
  panel.querySelector('#catalog-play').onclick = () => play();
  panel.querySelector('#catalog-enqueue').onclick = () => enqueue();
  for (const id of [
    'catalog-search',
    'catalog-group',
    'catalog-sort',
    'catalog-descending',
    'catalog-filter',
  ])
    panel
      .querySelector(`#${id}`)
      .addEventListener(id === 'catalog-search' ? 'input' : 'change', () =>
        changed(true),
      );
  panel.querySelector('#playlist-save').onclick = attempt(async () => {
    await window.musicLibrary.playlist(
      $('playlist-name').value,
      queue.tracks.map((t) => t.id),
    );
    await library.refresh();
    refresh();
    report('Playlist saved.');
  });
  panel.querySelector('#playlist-update').onclick = attempt(async () => {
    const id = $('saved-playlists').value;
    const existing = library.playlists.find((p) => p.id === id);
    if (!existing) throw new Error('Select a saved playlist');
    await window.musicLibrary.playlist(
      $('playlist-name').value || existing.name,
      queue.tracks.map((t) => t.id),
      id,
    );
    await library.refresh();
    refresh();
    report('Playlist updated.');
  });
  panel.querySelector('#playlist-load').onclick = attempt(() =>
    loadPlaylist($('saved-playlists').value, false),
  );
  panel.querySelector('#playlist-append').onclick = attempt(() =>
    loadPlaylist($('saved-playlists').value, true),
  );
  panel.querySelector('#playlist-delete').onclick = attempt(async () => {
    await window.musicLibrary.deletePlaylist($('saved-playlists').value);
    await library.refresh();
    refresh();
  });
  playback.querySelector('#shuffle').onchange = () => {
    queue.shuffle = $('shuffle').checked;
    queue.resetOrder();
    savePlayback();
  };
  playback.querySelector('#media-keys').onchange = () => savePlayback();
  playback.querySelector('#repeat').onchange = () => {
    const mode = $('repeat').value;
    queue.repeat = mode === 'embedded' ? 'off' : mode;
    queue.resetOrder();
    engine.setLoopMode(mode === 'embedded' ? 'embedded' : 'off');
    refreshLoop();
    savePlayback();
  };
  function refreshLoop() {
    const select = playback.querySelector('#repeat');
    select.value = engine.loopMode === 'embedded' ? 'embedded' : queue.repeat;
    select.querySelector('[value=embedded]').disabled = !engine.loopMetadata;
    const loop = engine.loopMetadata;
    playback.querySelector('#loop-status').textContent = loop
      ? `Embedded loop: ${(loop.startFrame / loop.sampleRate).toFixed(3)}–${(loop.endFrameExclusive / loop.sampleRate).toFixed(3)} s (${loop.source}). ${engine.loopWarnings.join('; ')}`
      : engine.loopPending
        ? 'Reading embedded loop metadata…'
        : engine.loopWarnings.join('; ') ||
          'No valid embedded loop markers in this track.';
  }
  engine.addEventListener('loopchange', refreshLoop);
  const bands = frequencies.map((frequency, index) => {
    const label = document.createElement('label');
    label.textContent =
      frequency < 1000 ? `${frequency} Hz` : `${frequency / 1000} kHz`;
    const output = document.createElement('output');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = -12;
    input.max = 12;
    input.step = 1;
    input.value = engine.equalizerValues[index];
    input.setAttribute('aria-label', `Equalizer ${frequency} Hz`);
    output.value = `${input.value} dB`;
    input.oninput = () => {
      const values = [...engine.equalizerValues];
      values[index] = Number(input.value);
      engine.setEqualizer(values);
      output.value = `${input.value} dB`;
      savePlayback();
    };
    label.append(input, output);
    return { label, input, output };
  });
  playback
    .querySelector('#equalizer-bands')
    .append(...bands.map((b) => b.label));
  playback.querySelector('#equalizer-reset').onclick = () => {
    engine.setEqualizer([]);
    refresh();
    savePlayback();
  };
  function refresh() {
    const select = panel.querySelector('#saved-playlists');
    const selected = select.value;
    select.replaceChildren(
      ...library.playlists.map((p) => {
        const option = document.createElement('option');
        option.value = p.id;
        option.textContent = `${p.name} (${p.ids.length})`;
        return option;
      }),
    );
    if (library.playlists.some((p) => p.id === selected))
      select.value = selected;
    playback.querySelector('#shuffle').checked = queue.shuffle;
    refreshLoop();
    bands.forEach((band, index) => {
      band.input.value = engine.equalizerValues[index];
      band.output.value = `${engine.equalizerValues[index]} dB`;
    });
  }
  return { panel, playback, refresh };
}
