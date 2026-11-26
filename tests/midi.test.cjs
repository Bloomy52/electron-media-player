const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { LibraryStore } = require('../src/library/store.cjs');

test('MIDI sidecars override a persisted default and invalid sidecars report an error', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'wmp-midi-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const midi = path.join(directory, 'Song.sseq.mid');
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

test('virtual GS kits fall back to melodic lookups only in banks without real drums', async () => {
  const { installDrumPresetFallback } =
    await import('../src/audio/decoder/midi.mjs');
  const virtualKit = { keyParams: [] };
  const melodic = { name: 'Program 127' };
  const patch = { isGMGSDrum: true, program: 127 };
  const soundBank = { presets: [melodic] };
  const calls = [];
  const soundBankManager = {
    soundBankList: [{ soundBank }],
    getPreset(request, system) {
      calls.push([request, system]);
      return request.isGMGSDrum ? virtualKit : melodic;
    },
  };
  installDrumPresetFallback({ soundBankManager });
  assert.equal(soundBankManager.getPreset(patch, 'gs'), melodic);
  assert.deepEqual(calls.splice(0), [
    [patch, 'gs'],
    [{ ...patch, isGMGSDrum: false }, 'gs'],
  ]);
  soundBank.presets.push({ isDrum: true });
  assert.equal(soundBankManager.getPreset(patch, 'gs'), virtualKit);
  assert.deepEqual(calls, [[patch, 'gs']]);
});

test('streamed MIDI PCM matches SpessaSynth rendering into fresh samples', async () => {
  const {
    BasicMIDI,
    BasicSoundBank,
    MIDIBuilder,
    SoundBankLoader,
    SpessaLog,
    SpessaSynthProcessor,
    SpessaSynthSequencer,
  } = await import('spessasynth_core');
  const { installDrumPresetFallback, streamMidi } =
    await import('../src/audio/decoder/midi.mjs');
  SpessaLog.setLogLevel(false, false, false);
  const builder = new MIDIBuilder();
  builder.noteOn(0, 0, 0, 69, 100);
  builder.noteOff(240, 0, 0, 69);
  const midiBytes = builder.writeMIDI();
  const midi = BasicMIDI.fromArrayBuffer(midiBytes);
  const bank = BasicSoundBank.getSampleSoundBankFile();
  const rate = 44100;
  const frames = Math.round((midi.duration + 1) * rate);
  const buffer = new SharedArrayBuffer(32 + frames * 2 * 4);
  const result = await streamMidi({
    file: new File([midiBytes], 'test.mid'),
    soundFont: new Blob([bank]),
    buffer,
    rate,
    position: 0,
  });
  assert.deepEqual(result, { cancelled: false, frames });

  const synth = new SpessaSynthProcessor(rate, {
    eventsEnabled: false,
    effectsEnabled: true,
  });
  installDrumPresetFallback(synth);
  synth.soundBankManager.addSoundBank(
    SoundBankLoader.fromArrayBuffer(bank),
    'reference',
  );
  await synth.ready;
  const sequencer = new SpessaSynthSequencer(synth);
  sequencer.skipToFirstNoteOn = false;
  sequencer.loadNewSongList([midi]);
  sequencer.play();
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  try {
    for (let offset = 0; offset < frames; offset += 128) {
      sequencer.processTick();
      synth.process(left, right, offset, Math.min(128, frames - offset));
    }
  } finally {
    synth.destroy();
  }
  assert.ok(left.some((sample) => Math.abs(sample) > 0.01));
  const actual = new Float32Array(buffer, 32);
  for (let frame = 0; frame < frames; frame++) {
    const difference = Math.max(
      Math.abs(left[frame] - actual[frame * 2]),
      Math.abs(right[frame] - actual[frame * 2 + 1]),
    );
    assert.ok(difference <= 1e-6, `MIDI PCM differs at frame ${frame}`);
  }
});

test('MIDI loop audio resumes after seeking close to the end marker', async (t) => {
  const { once } = require('node:events');
  const { pathToFileURL } = require('node:url');
  const { Worker } = require('node:worker_threads');
  const { BasicSoundBank, MIDIBuilder, SpessaLog } =
    await import('spessasynth_core');
  const { readMidiLoop } = await import('../src/audio/decoder/midi.mjs');
  SpessaLog.setLogLevel(false, false, false);
  const midi = new MIDIBuilder();
  midi.noteOn(0, 0, 0, 60, 100);
  midi.noteOff(240, 0, 0, 60);
  const file = new File([midi.writeMIDI()], 'loop.mid');
  assert.equal((await readMidiLoop(file)).loop, null);
  midi.setTempo(240, 60);
  midi.controllerChange(240, 0, 0, 116, 0);
  midi.noteOn(240, 0, 0, 72, 100);
  midi.noteOff(488, 0, 0, 72);
  midi.controllerChange(488, 0, 0, 117, 0);
  const marked = new File([midi.writeMIDI()], 'loop.mid');
  const { loop, warnings } = await readMidiLoop(marked);
  assert.deepEqual(warnings, []);
  assert.deepEqual(loop, {
    enabled: false,
    source: 'midi',
    startFrame: 250000,
    endFrameExclusive: 766667,
    sampleRate: 1000000,
  });
  const rate = 44100;
  const start = Math.round((loop.startFrame * rate) / loop.sampleRate);
  const end = Math.round((loop.endFrameExclusive * rate) / loop.sampleRate);
  // This seek lets the pinned sequencer reach EOF one rendering block before
  // the PCM ring reaches the loop boundary.
  const framesUntilWrap = 129;
  const regionFrames = end - start;
  const capacity = framesUntilWrap + 2 * regionFrames;
  const buffer = new SharedArrayBuffer(32 + capacity * 8);
  const control = new Int32Array(buffer, 0, 8);
  const worker = new Worker(
    `const { parentPort, workerData } = require('node:worker_threads');
    (async () => {
      const { moduleUrl, bytes, ...request } = workerData;
      const { streamMidi } = await import(moduleUrl);
      const file = new File([bytes], 'loop.mid');
      parentPort.postMessage(await streamMidi({ ...request, file }));
    })().catch((error) => { throw error; });`,
    {
      eval: true,
      workerData: {
        moduleUrl: pathToFileURL(
          path.resolve(__dirname, '../src/audio/decoder/midi.mjs'),
        ).href,
        bytes: await marked.arrayBuffer(),
        soundFont: new Blob([BasicSoundBank.getSampleSoundBankFile()]),
        buffer,
        position: (end - framesUntilWrap) / rate,
        rate,
        loop,
      },
    },
  );
  t.after(() => worker.terminate());
  const result = once(worker, 'message');
  const filled = (async () => {
    for (let count = 0; count < 500; count++) {
      if (Atomics.load(control, 2) === capacity) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.fail('MIDI loop did not fill the ring past the end marker');
  })();
  await Promise.race([
    filled,
    result.then(() => assert.fail('Loop stream ended before cancellation')),
  ]);
  assert.equal(Atomics.load(control, 5), 0);
  const samples = new Float32Array(buffer, 32);
  for (let wrap = 0; wrap < 2; wrap++) {
    const region = framesUntilWrap + wrap * regionFrames;
    const midpoint = region + Math.floor(regionFrames / 2);
    assert.ok(
      samples
        .subarray(2 * midpoint, 2 * (region + regionFrames))
        .some((value) => Math.abs(value) > 0.01),
      `Expected audible PCM after wrap ${wrap + 1}`,
    );
  }
  Atomics.store(control, 4, 1);
  Atomics.notify(control, 2);
  assert.deepEqual((await result)[0], { cancelled: true, frames: capacity });
});
