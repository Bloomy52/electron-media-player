import {
  BasicMIDI,
  SoundBankLoader,
  SpessaLog,
  SpessaSynthProcessor,
  SpessaSynthSequencer,
} from 'spessasynth_core';

// Preserve a short release/effects tail after the last MIDI event.
const releaseSeconds = 1;

async function readMidi(file) {
  SpessaLog.setLogLevel(false, false, false);
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength < 14 || new DataView(bytes).getUint32(0) !== 0x4d546864)
    throw new Error('Invalid Standard MIDI File.');
  const midi = BasicMIDI.fromArrayBuffer(bytes, file.name);
  if (!Number.isFinite(midi.duration) || midi.duration < 0)
    throw new Error('Invalid MIDI duration.');
  return midi;
}

export async function probeMidi(file) {
  const midi = await readMidi(file);
  return {
    title: file.name.replace(/\.[^.]+$/, ''),
    container: 'smf',
    codec: 'midi',
    duration: midi.duration + releaseSeconds,
  };
}

export function installDrumPresetFallback(synth) {
  // Port of the local SpessaSynth fix (60a8701d). getPreset is internal in 4.4.10.
  const manager = synth.soundBankManager;
  const getPreset = manager.getPreset.bind(manager);
  manager.getPreset = (patch, system) => {
    const preset = getPreset(patch, system);
    if (
      patch.isGMGSDrum &&
      preset &&
      'keyParams' in preset &&
      !manager.soundBankList.some(({ soundBank }) =>
        soundBank.presets.some((candidate) => candidate.isDrum),
      )
    )
      return getPreset({ ...patch, isGMGSDrum: false }, system);
    return preset;
  };
}

export async function streamMidi({ file, soundFont, buffer, rate, position }) {
  const midi = await readMidi(file);
  const synth = new SpessaSynthProcessor(rate, {
    eventsEnabled: false,
    effectsEnabled: true,
  });
  try {
    installDrumPresetFallback(synth);
    synth.soundBankManager.addSoundBank(
      SoundBankLoader.fromArrayBuffer(await soundFont.arrayBuffer()),
      'selected',
    );
    await synth.ready;

    const sequencer = new SpessaSynthSequencer(synth);
    sequencer.skipToFirstNoteOn = false;
    sequencer.loadNewSongList([midi]);
    sequencer.loopCount = 0;
    sequencer.currentTime = Math.min(position, midi.duration);
    sequencer.play();

    const control = new Int32Array(buffer, 0, 8);
    const samples = new Float32Array(buffer, 32);
    const capacity = samples.length / 2;
    const left = new Float32Array(128);
    const right = new Float32Array(128);
    const total = Math.max(
      0,
      Math.round((midi.duration + releaseSeconds) * rate) -
        Math.round(position * rate),
    );
    let frames = 0;
    while (frames < total && !Atomics.load(control, 4)) {
      const available = Atomics.load(control, 2);
      const count = Math.min(left.length, total - frames, capacity - available);
      if (count === 0) {
        Atomics.wait(control, 2, available, 100);
        continue;
      }
      sequencer.processTick();
      // SpessaSynth adds into the supplied output arrays.
      left.fill(0);
      right.fill(0);
      synth.process(left, right, 0, count);
      const write = Atomics.load(control, 1);
      for (let frame = 0; frame < count; frame++) {
        const offset = ((write + frame) % capacity) * 2;
        samples[offset] = left[frame];
        samples[offset + 1] = right[frame];
      }
      Atomics.store(control, 1, (write + count) % capacity);
      Atomics.add(control, 2, count);
      frames += count;
    }
    const cancelled = !!Atomics.load(control, 4);
    if (!cancelled) Atomics.store(control, 5, 1);
    return { cancelled, frames };
  } finally {
    synth.destroy();
  }
}
