const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { LibraryStore } = require('../src/library/store.cjs');
test('persistent library scans nested folders, indexes metadata/art, detects copies and missing files, and preserves playlists', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-library-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const music = path.join(dir, 'music');
  await fs.mkdir(path.join(music, 'nested'), { recursive: true });
  const one = path.join(music, 'one.wav'),
    copy = path.join(music, 'nested', 'copy.flac');
  await fs.writeFile(one, 'same content');
  await fs.writeFile(copy, 'same content');
  await fs.writeFile(path.join(music, 'skip.txt'), 'ignore');
  await fs.symlink(music, path.join(music, 'loop'));
  const store = await new LibraryStore(path.join(dir, 'db')).open();
  store.data.roots = [music];
  let progress = 0;
  const scan = await store.scan([music], false, () => progress++);
  assert.equal(scan.found, 2);
  assert.ok(progress);
  assert.equal(store.snapshot().tracks.length, 2);
  const tracks = store.snapshot().tracks;
  assert.equal(tracks.filter((track) => track.duplicateOf).length, 1);
  const id = tracks.find((track) => track.name === 'one.wav').id;
  const art = { mime: 'image/png', bytes: new Uint8Array([137, 80, 78, 71]) };
  await store.index(
    id,
    {
      title: 'Indexed song',
      artist: 'Artist',
      album: 'Album',
      genre: 'Jazz',
      duration: 3,
      trackNumber: '2/12',
      codec: 'pcm_s16le',
      container: 'wav',
    },
    art,
  );
  assert.equal(store.track(id).trackNumber, 2);
  assert.deepEqual(await store.artwork(id), art);
  const playlist = await store.savePlaylist('Favourites', [id, id]);
  await store.saveQueue({ ids: [id], index: 0 });
  await store.playback({
    shuffle: true,
    repeat: 'all',
    equalizer: Array(10).fill(0),
  });
  const reopened = await new LibraryStore(path.join(dir, 'db')).open();
  assert.equal(reopened.track(id).genre, 'Jazz');
  assert.equal(reopened.data.queue.index, 0);
  assert.equal(reopened.data.playlists[0].id, playlist.id);
  assert.deepEqual(reopened.data.playlists[0].ids, [id, id]);
  await reopened.scan([music], false);
  assert.equal(reopened.track(id).needsIndex, false);
  await fs.unlink(one);
  await reopened.scan([music], false);
  assert.equal(reopened.track(id).missing, true);
  assert.equal(reopened.data.playlists[0].ids.length, 2);
  await fs.writeFile(one, 'new content');
  await reopened.scan([music], false);
  assert.equal(reopened.track(id).missing, false);
  assert.equal(reopened.track(id).needsIndex, true);
  await reopened.index(id, { title: 'New metadata' }, null);
  await reopened.scan([music], true);
  assert.equal(reopened.track(id).needsIndex, true);
  await reopened.savePlaylist('Renamed', [id], playlist.id);
  assert.equal(reopened.data.playlists[0].name, 'Renamed');
  await reopened.deletePlaylist(playlist.id);
  assert.equal(reopened.data.playlists.length, 0);
  await assert.rejects(reopened.read('../../etc/passwd'));
  await assert.rejects(reopened.savePlaylist('Bad', ['invalid']));
  await assert.rejects(
    reopened.playback({
      shuffle: true,
      repeat: 'one',
      equalizer: Array(10).fill(99),
    }),
  );
});
test('cancelled scans preserve existing entries and corrupt databases are never overwritten', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-cancel-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = await new LibraryStore(dir).open();
  const music = path.join(dir, 'music');
  await fs.mkdir(music);
  for (let i = 0; i < 25; i++)
    await fs.writeFile(path.join(music, `${i}.wav`), `sound ${i}`);
  const result = await store.scan([music], false, () => {
    store.cancelled = true;
  });
  assert.equal(result.cancelled, true);
  assert.ok(result.found <= 20);
  assert.equal(
    store.data.tracks.some((track) => track.missing),
    false,
  );
  const invalid = '{not a database';
  await fs.writeFile(store.file, invalid);
  await assert.rejects(new LibraryStore(dir).open(), /preserved/);
  assert.equal(await fs.readFile(store.file, 'utf8'), invalid);
});
test('concurrent catalog saves coalesce and remain valid after reopening', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-writes-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = await new LibraryStore(dir).open();
  await Promise.all(
    Array.from({ length: 30 }, (_, index) =>
      store.savePlaylist(`List ${index}`, []),
    ),
  );
  const loaded = await new LibraryStore(dir).open();
  assert.equal(loaded.data.playlists.length, 30);
});

test('metadata journal replays updates, tolerates a torn tail and cannot roll back a compacted snapshot', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-journal-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = await new LibraryStore(path.join(dir, 'db')).open();
  const file = path.join(dir, 'song.wav');
  await fs.writeFile(file, 'audio');
  const { tracks } = await store.addFiles([file]);
  const id = tracks[0].id;
  await store.index(id, { title: 'First' }, null);
  const oldJournal = await fs.readFile(store.journal, 'utf8');
  const recovered = await new LibraryStore(path.join(dir, 'db')).open();
  assert.equal(recovered.track(id).title, 'First');
  await recovered.index(id, { title: 'Latest' }, null);
  await recovered.save();
  await fs.writeFile(recovered.journal, oldJournal + '{"torn":');
  const compacted = await new LibraryStore(path.join(dir, 'db')).open();
  assert.equal(compacted.track(id).title, 'Latest');
  assert.equal(await fs.readFile(compacted.journal, 'utf8'), '');
  await compacted.index(id, { title: 'After recovery' }, null);
  assert.equal(
    (await new LibraryStore(path.join(dir, 'db')).open()).track(id).title,
    'After recovery',
  );
});

test('changed-file metadata cannot overwrite a newer scan fingerprint', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-version-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'track.wav');
  await fs.writeFile(file, 'first');
  const store = await new LibraryStore(path.join(dir, 'db')).open();
  const { tracks } = await store.addFiles([file]);
  const id = tracks[0].id;
  const modified = store.track(id).modified;
  await fs.writeFile(file, 'replacement audio');
  await fs.utimes(file, new Date(), new Date(Date.now() + 2000));
  await store.register(file);
  await assert.rejects(
    store.index(id, { title: 'stale' }, null, modified),
    /File changed/,
  );
  assert.notEqual(store.track(id).title, 'stale');
  assert.equal(store.track(id).needsIndex, true);
  const source = await store.read(id);
  await store.index(id, { title: 'fresh' }, null, source.modified);
  assert.equal(store.track(id).title, 'fresh');
  assert.equal(store.track(id).needsIndex, false);
});

test('idle cancellation never poisons subsequent file imports', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-idle-cancel-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'song.wav');
  await fs.writeFile(file, 'audio');
  const store = await new LibraryStore(path.join(dir, 'db')).open();
  store.cancelled = true;
  const result = await store.addFiles([file]);
  assert.equal(result.errors.length, 0);
  assert.equal(result.tracks.length, 1);
});
test('embedded mode preference persists separately from markers and rejects invalid modes', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-loop-settings-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = await new LibraryStore(dir).open();
  const settings = {
    shuffle: false,
    repeat: 'off',
    equalizer: Array(10).fill(0),
    loopMode: 'embedded',
  };
  await store.playback(settings);
  const reopened = await new LibraryStore(dir).open();
  assert.equal(reopened.snapshot().playback.loopMode, 'embedded');
  assert.equal(reopened.snapshot().playback.startFrame, undefined);
  await assert.rejects(
    store.playback({ ...settings, loopMode: 'unknown' }),
    /Invalid playback/,
  );
});
