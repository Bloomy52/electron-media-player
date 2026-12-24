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
  // Each page becomes one tab of the shared Options window.
  const page = (markup) => {
    const section = document.createElement('section');
    section.innerHTML = markup;
    return section;
  };
  const playback = page(`
    <fieldset><legend>Play order</legend>
      <label><input id="shuffle" type="checkbox"> Shuffle</label>
      <label>Repeat <select id="repeat"><option value="off">Off</option><option value="embedded">Embedded loop</option><option value="one">Repeat track</option><option value="all">All tracks</option></select></label>
      <p id="loop-status" role="status"></p>
    </fieldset>
    <fieldset><legend>Keyboard</legend>
      <label><input id="media-keys" type="checkbox" checked> Use the keyboard's media keys</label>
      <p id="media-key-status"></p>
    </fieldset>
    <p>Tracks play without a gap when the next one is ready in time. Some file types depend on the system's own player.</p>`);
  const folders = page(`
    <fieldset><legend>Folders in your library</legend>
      <ul class="well" id="library-folders"></ul>
      <div class="btns"><button id="library-folder">Add folder…</button><button id="library-refresh">Look for changes</button><button id="library-rescan">Read all tags again</button><button id="library-cancel">Stop looking</button></div>
    </fieldset>
    <fieldset><legend>Music shown in the library</legend>
      <label>Search <input id="catalog-search" type="search" placeholder="Title, artist, album or genre"></label>
      <label>Show <select id="catalog-filter"><option value="all">All files</option><option value="duplicates">Duplicate copies</option><option value="missing">Missing files</option><option value="errors">Unreadable files</option></select></label>
      <label>Organize by <select id="catalog-group"><option value="title">Songs</option><option value="artist">Artists</option><option value="album">Albums</option><option value="genre">Genres</option></select></label>
      <label>Sort by <select id="catalog-sort"><option value="title">Title</option><option value="artist">Artist</option><option value="album">Album and track</option><option value="genre">Genre</option><option value="duration">Length</option><option value="name">File name</option></select></label>
      <label><input id="catalog-descending" type="checkbox"> Reverse order</label>
      <div class="btns"><button id="catalog-play">Play all shown</button><button id="catalog-enqueue">Add all shown to list</button></div>
      <p id="catalog-count" role="status"></p>
    </fieldset>`);
  const playlists = page(`
    <fieldset><legend>Save the Now Playing list</legend>
      <label>Name <input id="playlist-name" maxlength="100"></label>
      <div class="btns"><button id="playlist-save">Save as new playlist</button></div>
    </fieldset>
    <fieldset><legend>Saved playlists</legend>
      <select id="saved-playlists" aria-label="Saved playlists" size="5"></select>
      <div class="btns"><button id="playlist-load">Open this list</button><button id="playlist-append">Add to Now Playing</button><button id="playlist-update">Replace with Now Playing</button><button id="playlist-delete">Delete</button></div>
    </fieldset>`);
  const equalizer = page(`
    <div class="eq10" id="equalizer-bands"></div>
    <div class="btns"><button id="equalizer-reset">Reset to flat</button></div>
    <p>Each band goes from −12 to +12 dB. Boosting lowers the overall level slightly to avoid distortion.</p>`);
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
  folders.querySelector('#library-folder').onclick = scan(true);
  folders.querySelector('#library-refresh').onclick = scan(false);
  folders.querySelector('#library-rescan').onclick = attempt(async () => {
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
  folders.querySelector('#library-cancel').onclick = attempt(() =>
    library.cancel(),
  );
  folders.querySelector('#catalog-play').onclick = () => play();
  folders.querySelector('#catalog-enqueue').onclick = () => enqueue();
  for (const id of [
    'catalog-search',
    'catalog-group',
    'catalog-sort',
    'catalog-descending',
    'catalog-filter',
  ])
    folders
      .querySelector(`#${id}`)
      .addEventListener(id === 'catalog-search' ? 'input' : 'change', () =>
        changed(true),
      );
  playlists.querySelector('#playlist-save').onclick = attempt(async () => {
    await window.musicLibrary.playlist(
      $('playlist-name').value,
      queue.tracks.map((t) => t.id),
    );
    await library.refresh();
    refresh();
    report('Playlist saved.');
  });
  playlists.querySelector('#playlist-update').onclick = attempt(async () => {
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
  playlists.querySelector('#playlist-load').onclick = attempt(() =>
    loadPlaylist($('saved-playlists').value, false),
  );
  playlists.querySelector('#playlist-append').onclick = attempt(() =>
    loadPlaylist($('saved-playlists').value, true),
  );
  playlists.querySelector('#playlist-delete').onclick = attempt(async () => {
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
    const name = frequency < 1000 ? `${frequency}` : `${frequency / 1000}K`;
    const output = document.createElement('output');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = -12;
    input.max = 12;
    input.step = 1;
    input.value = engine.equalizerValues[index];
    input.setAttribute('aria-label', `Equalizer ${frequency} Hz`);
    output.value = input.value;
    input.oninput = () => {
      const values = [...engine.equalizerValues];
      values[index] = Number(input.value);
      engine.setEqualizer(values);
      output.value = input.value;
      savePlayback();
    };
    label.append(output, input, name);
    return { label, input, output };
  });
  equalizer
    .querySelector('#equalizer-bands')
    .append(...bands.map((b) => b.label));
  equalizer.querySelector('#equalizer-reset').onclick = () => {
    engine.setEqualizer([]);
    refresh();
    savePlayback();
  };
  function refresh() {
    const select = playlists.querySelector('#saved-playlists');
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
    folders.querySelector('#library-folders').replaceChildren(
      ...(library.roots.length ? library.roots : ['No folders yet']).map(
        (text) => {
          const item = document.createElement('li');
          item.textContent = text;
          return item;
        },
      ),
    );
    playback.querySelector('#shuffle').checked = queue.shuffle;
    refreshLoop();
    bands.forEach((band, index) => {
      band.input.value = engine.equalizerValues[index];
      band.output.value = engine.equalizerValues[index];
    });
  }
  return {
    pages: { playback, library: folders, playlists, equalizer },
    refresh,
  };
}
