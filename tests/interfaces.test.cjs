const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  presentations,
  getPresentation,
} = require('../src/interfaces/registry.cjs');
const { menuItems } = require('../src/interfaces/menu-items.cjs');
const menuState = {
  versions: presentations,
  generation: '9',
  families: [{ id: 'legacy:bars', label: 'Bars and Waves' }],
  family: 'legacy:bars',
  playlists: [{ id: 'p1', name: 'Sunday' }],
  view: 'now',
  nowDisplay: 'visualization',
  artworkDisplay: false,
  compactNow: false,
  listHidden: false,
  libraryGroup: 'title',
  hasTracks: false,
  shuffle: true,
  repeat: 'one',
  canLoop: false,
  muted: false,
};
test('presentation registry has unique IDs and safely falls back to WMP 8', () => {
  assert.equal(
    new Set(presentations.map((item) => item.id)).size,
    presentations.length,
  );
  assert.deepEqual(
    presentations.map((p) => p.id),
    ['7', '8', '9', '10', '11', '12'],
  );
  assert.equal(getPresentation('unknown').id, '8');
  assert.equal(getPresentation('__proto__').id, '8');
  for (const definition of presentations) {
    const slots = [...definition.template.matchAll(/data-slot="([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert.equal(new Set(slots).size, slots.length);
    // Every version offers the full set of live controls exactly once.
    for (const shared of [
      'stage',
      'libraryList',
      'playlist',
      'queuePages',
      'empty',
      'previous',
      'play',
      'stop',
      'next',
      'seek',
      'volume',
      'elapsed',
      'status',
    ])
      assert.ok(slots.includes(shared), `${definition.id} includes ${shared}`);
    assert.ok(
      !definition.template.includes('<canvas'),
      'interfaces retain the shared canvas',
    );
    assert.ok(
      !definition.template.includes('<audio'),
      'interfaces do not own audio',
    );
  }
});
const { libraryEntries } = require('../src/library/presentation.cjs');
test('library presentation filters and groups without mutating playlist order or indices', () => {
  const tracks = [
    { title: 'Zulu', artist: 'B', album: 'First' },
    { title: 'Alpha', artist: 'A', album: 'Other' },
    { title: 'Beta', artist: 'B', album: 'First' },
  ];
  assert.deepEqual(
    libraryEntries(tracks, '', 'artist').map((item) => item.index),
    [1, 0, 2],
  );
  assert.deepEqual(
    libraryEntries(tracks, 'FIRST').map((item) => item.index),
    [2, 0],
  );
  assert.deepEqual(
    tracks.map((item) => item.title),
    ['Zulu', 'Alpha', 'Beta'],
  );
  assert.equal(libraryEntries(tracks, 'missing').length, 0);
});

test('album browser keeps original playlist indices, separates artists and chooses available artwork', () => {
  const { albumEntries } = require('../src/library/presentation.cjs');
  const entries = [
    { index: 3, track: { title: 'B', artist: 'A', album: 'Same' } },
    {
      index: 8,
      track: {
        title: 'A',
        artist: 'A',
        album: 'Same',
        artworkURL: 'blob:cover',
      },
    },
    { index: 4, track: { title: 'C', artist: 'B', album: 'Same' } },
    { index: 9, track: { title: 'No tags' } },
  ];
  const groups = albumEntries(entries);
  assert.equal(groups.length, 3);
  const first = groups.find((g) => g.artist === 'A');
  assert.deepEqual(
    first.entries.map((e) => e.index),
    [3, 8],
  );
  assert.equal(first.artworkURL, 'blob:cover');
  assert.notEqual(first.key, groups.find((g) => g.artist === 'B').key);
  assert.ok(
    groups.some(
      (g) => g.album === 'Unknown album' && g.artist === 'Unknown artist',
    ),
  );
  assert.equal(entries[0].index, 3);
});

test('every version can be reached from every other one, and views have buttons', () => {
  for (const { id, template } of presentations) {
    assert.ok(template.includes('data-menu="versions"'), `${id} versions`);
    for (const view of ['now', 'library'])
      assert.ok(template.includes(`data-view="${view}"`), `${id} ${view}`);
    for (const command of ['window-minimize', 'window-close'])
      assert.ok(template.includes(`data-command="${command}"`), `${id}`);
    // Each menu named in a template must exist.
    for (const [, name] of template.matchAll(/data-menu="([^"]+)"/g))
      assert.ok(menuItems(name, menuState).length, `${id} ${name}`);
  }
  assert.throws(() => menuItems('constructor', menuState), /Unknown menu/);
});

test('menus reflect the current player state', () => {
  const checked = (items) =>
    items.filter((item) => item.checked).map((item) => item.label);
  assert.deepEqual(checked(menuItems('versions', menuState)), [
    'Version 9 Series',
  ]);
  assert.deepEqual(checked(menuItems('play', menuState)), ['Shuffle']);
  assert.ok(
    menuItems('play', menuState).find((item) => item.label === 'Stop').disabled,
  );
  assert.equal(menuItems('playlists', menuState)[0].data.playlist, 'p1');
  assert.ok(
    menuItems('playlists', { ...menuState, playlists: [] })[0].disabled,
  );
});

test('WMP 12 has its own Now Playing window and no WMP 11 task tabs', () => {
  const twelve = getPresentation('12');
  assert.ok(twelve.template.includes('Switch to Now Playing'));
  assert.ok(twelve.template.includes('Switch to Library'));
  assert.equal(twelve.compactNow, true);
  assert.ok(!twelve.template.includes('class="tabs"'));
  assert.ok(getPresentation('11').template.includes('class="tabs"'));
  assert.ok(
    presentations.every((item) => item.id === '12' || !item.compactNow),
  );
});

test('sculpted shells are drawn for the exact window size', () => {
  for (const id of ['7', '8', '9']) {
    const { shell } = getPresentation(id);
    for (const [width, height] of [
      [700, 545],
      [1200, 820],
    ]) {
      const svg = shell(width, height);
      assert.ok(svg.includes(`width="${width}"`), id);
      assert.ok(!/NaN|undefined/.test(svg), id);
    }
  }
});

test('album order groups by heading, then album, then track number', () => {
  const { albumOrder } = require('../src/library/presentation.cjs');
  const track = (title, artist, album, trackNumber, genre) => ({
    track: { title, artist, album, trackNumber, genre },
  });
  const entries = [
    track('Two', 'B', 'First', 2, 'Jazz'),
    track('Solo', 'A', 'Other', 1, 'Rock'),
    track('One', 'B', 'First', 1, 'Jazz'),
    track('Untagged'),
  ];
  const titles = (items) => items.map((item) => item.track.title);
  assert.deepEqual(titles(albumOrder(entries, 'title')), [
    'Solo',
    'One',
    'Two',
    'Untagged',
  ]);
  assert.deepEqual(titles(albumOrder(entries, 'genre')), [
    'One',
    'Two',
    'Solo',
    'Untagged',
  ]);
  // An explicit sort, such as length, keeps its order inside each album.
  assert.deepEqual(titles(albumOrder(entries, 'title', 'duration')), [
    'Solo',
    'Two',
    'One',
    'Untagged',
  ]);
  assert.equal(entries[0].heading, undefined);
});

test('reverse order reverses the headings, albums and tracks of album sections', () => {
  const { albumOrder } = require('../src/library/presentation.cjs');
  const track = (title, artist, album, trackNumber, duration) => ({
    title,
    artist,
    album,
    trackNumber,
    duration,
  });
  const tracks = [
    track('A1', 'A', 'Only', 1, 10),
    track('B1', 'B', 'First', 1, 30),
    track('B2', 'B', 'First', 2, 20),
    track('B3', 'B', 'Second', 1, 40),
  ];
  const titles = (sort, descending) =>
    albumOrder(
      libraryEntries(tracks, '', 'artist', sort, descending),
      'artist',
      sort,
      descending,
    ).map((item) => item.track.title);
  assert.deepEqual(titles('album', false), ['A1', 'B1', 'B2', 'B3']);
  assert.deepEqual(titles('album', true), ['B3', 'B2', 'B1', 'A1']);
  assert.deepEqual(titles('title', true), ['B3', 'B2', 'B1', 'A1']);
  assert.deepEqual(titles('duration', false), ['A1', 'B2', 'B1', 'B3']);
  assert.deepEqual(titles('duration', true), ['B3', 'B1', 'B2', 'A1']);
});

test('an album split across pages keeps its cover on each page', () => {
  const { albumCovers } = require('../src/library/presentation.cjs');
  const entry = (title, albumKey, artworkMime = null) => ({
    albumKey,
    track: { title, artworkMime },
  });
  const all = [
    entry('One', 'split', 'image/png'),
    entry('Two', 'split'),
    entry('Three', 'plain'),
    entry('Four', 'own', 'image/png'),
    entry('Five', 'own', 'image/png'),
  ];
  assert.equal(albumCovers(all.slice(1), all).get('split').title, 'One');
  assert.equal(albumCovers(all.slice(1), all).has('plain'), false);
  // A cover already on the page is used before one from another page.
  assert.equal(albumCovers(all.slice(4), all).get('own').title, 'Five');
});

test('every version has a Repeat button, and the menus offer each repeat mode', () => {
  for (const { id, template } of presentations)
    assert.equal(
      template.split('data-command="repeat"').length,
      2,
      `version ${id}`,
    );
  const repeat = menuItems('play', menuState).find(
    (item) => item.label === 'Repeat',
  );
  assert.deepEqual(
    repeat.items.map((item) => [item.data.repeat, item.checked, item.disabled]),
    [
      ['off', false, false],
      ['all', false, false],
      ['one', true, false],
      ['embedded', false, true],
    ],
  );
});
