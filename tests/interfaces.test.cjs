const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  presentations,
  getPresentation,
} = require('../src/interfaces/registry.cjs');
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
    for (const shared of [
      'now',
      'library',
      'playlist',
      'track',
      'seek',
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

test('WMP 12 separates library commands and Now Playing from WMP 11 task tabs', () => {
  const twelve = getPresentation('12');
  assert.ok(twelve.template.includes('wmp12-library-tools'));
  assert.ok(twelve.template.includes('Switch to Now Playing'));
  assert.ok(twelve.template.includes('Switch to Library'));
  assert.ok(twelve.template.includes('wmp12-now-options'));
  assert.ok(!twelve.template.includes('class="task-tabs"'));
  assert.ok(getPresentation('11').template.includes('class="task-tabs"'));
  assert.ok(twelve.libraryTemplate.includes('Recorded TV'));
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
