const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { LibraryStore } = require('../src/library/store.cjs');

test('MIDI sidecars override a persisted default and invalid sidecars report an error', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-midi-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const midi = path.join(directory, 'Song.sseq.wav');
  const sidecar = path.join(directory, 'Song.sseq.sf2');
  const defaultBank = path.join(directory, 'General.sf2');
  const exampleBank = (sample) => Buffer.from(`RIFF0000sfbk${sample}`);
  await fs.writeFile(midi, 'MThd');
  await fs.writeFile(defaultBank, exampleBank(1));
  const profile = path.join(directory, 'profile');
  const library = new LibraryStore(profile);
  await library.open();
  const { tracks } = await library.addFiles([midi]);
  const [{ id }] = tracks;
  await library.index(id, { codec: 'midi' });
  await assert.rejects(library.soundFont(id), /choose a default SoundFont/);
  await library.setDefaultSoundFont(defaultBank);

  const reopened = new LibraryStore(profile);
  await reopened.open();
  assert.deepEqual(Buffer.from(await reopened.soundFont(id)), exampleBank(1));
  assert.equal(reopened.snapshot().defaultSoundFont, undefined);
  await fs.writeFile(sidecar, exampleBank(2));
  assert.deepEqual(Buffer.from(await reopened.soundFont(id)), exampleBank(2));
  await fs.writeFile(sidecar, 'broken');
  await assert.rejects(reopened.soundFont(id), /Invalid SF2/);
  await assert.rejects(
    reopened.soundFont('unknown'),
    /Invalid library track ID/,
  );
});
