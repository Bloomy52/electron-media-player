import {
  BasicMIDI,
  MIDIMessageTypes,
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

// MIDI has ticks and tempo changes instead of source samples. Use integer
// microseconds for the shared PCM clock, retaining ticks for sequencer jumps.
const midiTimebase = 1_000_000;

export async function readMidiLoop(file) {
  const midi = await readMidi(file);
  const { start, end, type } = midi.loop;
  const markerText = new TextDecoder();
  let startFound = false;
  let endFound = false;
  for (const track of midi.tracks) {
    for (const event of track.events) {
      if (event.ticks !== start && event.ticks !== end) continue;
      if ((event.statusByte & 0xf0) === MIDIMessageTypes.controllerChange) {
        const controller = event.data[0];
        if (event.ticks === start && (controller === 116 || controller === 118))
          startFound = true;
        if (event.ticks === end && (controller === 117 || controller === 119))
          endFound = true;
      } else if (event.statusByte === MIDIMessageTypes.marker) {
        const marker = markerText.decode(event.data).trim().toLowerCase();
        if (
          event.ticks === start &&
          (marker === 'start' || marker === 'loopstart')
        )
          startFound = true;
        if (event.ticks === end && marker === 'loopend') endFound = true;
      }
    }
  }
  if (!startFound || !endFound || type !== 'hard')
    return { loop: null, warnings: [] };

  const startFrame = Math.round(midi.midiTicksToSeconds(start) * midiTimebase);
  const endFrameExclusive = Math.round(
    midi.midiTicksToSeconds(end) * midiTimebase,
  );
  if (
    !Number.isSafeInteger(startFrame) ||
    !Number.isSafeInteger(endFrameExclusive) ||
    startFrame < 0 ||
    endFrameExclusive <= startFrame ||
    endFrameExclusive > Math.round(midi.duration * midiTimebase)
  )
    return { loop: null, warnings: ['Invalid MIDI loop bounds.'] };

  return {
    loop: {
      enabled: false,
      source: 'midi',
      startFrame,
      endFrameExclusive,
      sampleRate: midiTimebase,
    },
    warnings: [],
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

export async function streamMidi({
  file,
  soundFont,
  buffer,
  rate,
  position,
  loop,
}) {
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
    const loopStart = loop
      ? Math.round((loop.startFrame * rate) / loop.sampleRate)
      : 0;
    const end = loop
      ? Math.max(
          loopStart + 1,
          Math.round((loop.endFrameExclusive * rate) / loop.sampleRate),
        )
      : Math.round((midi.duration + releaseSeconds) * rate);
    let sourceFrame = Math.round(position * rate);
    if (loop && sourceFrame >= end) sourceFrame = loopStart;
    const jumpToLoopStart = () => {
      // Tick-based seeks preserve events exactly at the loop start after tempo changes.
      synth.stopAll(true);
      sequencer.setTimeTicks(midi.loop.start);
      // The sequencer can reach its own EOF before the rounded PCM boundary.
      // A tick seek restores MIDI state but leaves an EOF-paused sequencer paused.
      if (sequencer.paused) sequencer.play();
    };
    // A paused seek only records pausedTime, which play() would resume from
    // the next event; seek after play() so the requested time is honoured.
    sequencer.play();
    sequencer.currentTime = Math.min(sourceFrame / rate, midi.duration);
    if (loop && sourceFrame === loopStart) jumpToLoopStart();

    const control = new Int32Array(buffer, 0, 8);
    const samples = new Float32Array(buffer, 32);
    const capacity = samples.length / 2;
    const left = new Float32Array(128);
    const right = new Float32Array(128);
    let frames = 0;
    while (!Atomics.load(control, 4)) {
      if (sourceFrame >= end) {
        if (!loop) break;
        sourceFrame = loopStart;
        jumpToLoopStart();
      }
      const available = Atomics.load(control, 2);
      const count = Math.min(
        left.length,
        end - sourceFrame,
        capacity - available,
      );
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
      sourceFrame += count;
    }
    const cancelled = !!Atomics.load(control, 4);
    if (!cancelled) Atomics.store(control, 5, 1);
    return { cancelled, frames };
  } finally {
    synth.destroy();
  }
}
