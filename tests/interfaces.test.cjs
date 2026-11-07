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
