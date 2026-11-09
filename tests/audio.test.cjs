const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
test('shared audio engine handles native state, gain, seeks, clear and idempotent cleanup', async () => {
  class FakeAudio extends EventTarget {
    paused = true;
    duration = 10;
    currentTime = 0;
    canPlayType() {
      return 'probably';
    }
    async play() {
      this.paused = false;
      this.dispatchEvent(new Event('play'));
    }
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event('pause'));
    }
    load() {}
    removeAttribute() {
      this.src = '';
    }
  }
  let contexts = 0;
  let closed = 0;
  let disconnected = 0;
  const node = () => ({
    connect() {},
    disconnect() {
      disconnected++;
    },
  });
  global.Audio = FakeAudio;
  global.AudioContext = class {
    constructor() {
      contexts++;
    }
    sampleRate = 48000;
    audioWorklet = { async addModule() {} };
    createAnalyser() {
      return node();
    }
    createGain() {
      return {
        ...node(),
        gain: {
          value: 1,
          setTargetAtTime(value) {
            this.value = value;
          },
        },
      };
    }
    createBiquadFilter() {
      return {
        ...node(),
        frequency: { value: 0 },
        Q: { value: 0 },
        gain: {
          value: 0,
          setTargetAtTime(value) {
            this.value = value;
          },
        },
      };
    }
    createMediaElementSource() {
      return node();
    }
    async resume() {}
    async close() {
      closed++;
    }
  };
  global.AudioWorkletNode = class {
    constructor() {
      this.port = { postMessage() {} };
    }
    connect() {}
    disconnect() {
      disconnected++;
    }
  };
  const fake =
    'data:text/javascript,' +
    encodeURIComponent(
      'export class DecoderClient { cancel(){} destroy(){this.destroyed=true;} request(){return Promise.resolve({frames:48000});} }',
    );
  const source = fs
    .readFileSync('src/audio/engine.js', 'utf8')
    .replace("'./decoder/client'", JSON.stringify(fake))
    .replace(
      "'./formats.cjs'",
      JSON.stringify(pathToFileURL(path.resolve('src/audio/formats.cjs')).href),
    )
    .replace(
      "'./equalizer.cjs'",
      JSON.stringify(
        pathToFileURL(path.resolve('src/audio/equalizer.cjs')).href,
      ),
    )
    .replace("new URL('./pcm-worklet.js', import.meta.url)", "'test-worklet'");
  const { AudioEngine } = await import(
    'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
  );
  let ended = 0;
  const errors = [];
  const engine = new AudioEngine(
    () => {},
    (e) => errors.push(e),
    () => ended++,
  );
  const track = {
    url: 'blob:first',
    codec: 'mp3',
    container: 'mp3',
    duration: 10,
  };
  engine.load(track, false);
  await engine.play();
  assert.equal(engine.paused, false);
  assert.equal(contexts, 1);
  engine.volume = 0.3;
  assert.equal(engine.gain.gain.value, 0.3);
  engine.muted = true;
  assert.equal(engine.gain.gain.value, 0);
  engine.muted = false;
  engine.seek(99);
  assert.equal(engine.currentTime, 10);
  engine.seek(-5);
  assert.equal(engine.currentTime, 0);
  engine.load({ ...track, url: 'blob:second' }, false);
  await engine.play();
  assert.equal(contexts, 1);
  assert.equal(engine.src, 'blob:second');
  engine.element.dispatchEvent(new Event('ended'));
  assert.equal(ended, 1);
  await engine.play();
  engine.backend = 'pcm';
  const previousEpoch = engine.epoch;
  await engine.prepareNext({ ...track, id: 'prepared', file: {} });
  const prepared = engine.next;
  assert.equal(prepared.ownerEpoch, previousEpoch);
  engine.cancelNext();
  assert.equal(
    prepared.decoder.destroyed,
    undefined,
    'cancellation waits for worklet acknowledgement',
  );
  engine.output.port.onmessage({
    data: { type: 'transition', epoch: prepared.epoch, frames: 0 },
  });
  assert.equal(
    engine.track.id,
    'prepared',
    'an already audible handoff wins a concurrent cancellation',
  );
  engine.output.port.onmessage({
    data: { type: 'next-cancelled', epoch: prepared.epoch },
  });
  assert.equal(
    prepared.decoder.destroyed,
    undefined,
    'the promoted decoder remains alive',
  );
  await engine.prepareNext({ ...track, id: 'cancelled', file: {} });
  const cancelled = engine.next;
  engine.cancelNext();
  engine.output.port.onmessage({
    data: { type: 'next-cancelled', epoch: cancelled.epoch },
  });
  assert.equal(cancelled.decoder.destroyed, true);
  assert.ok(cancelled.epoch > prepared.epoch);
  await engine.prepareNext({ ...track, id: 'error-next', file: {} });
  const failed = engine.next;
  engine.report(new Error('Expected test failure'));
  assert.equal(engine.next, null);
  engine.output.port.onmessage({
    data: { type: 'next-cancelled', epoch: failed.epoch },
  });
  assert.equal(failed.decoder.destroyed, true);
  assert.equal(errors.pop(), 'Expected test failure');
  engine.load(track, false);
  engine.stop();
  assert.equal(engine.paused, true);
  engine.load(track, false);
  let release;
  engine.context.resume = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const pendingPlay = engine.play();
  await new Promise((resolve) => setImmediate(resolve));
  engine.pause();
  release();
  await pendingPlay;
  assert.equal(
    engine.paused,
    true,
    'pause supersedes pending graph/resume work',
  );
  engine.clear();
  assert.equal(engine.src, '');
  engine.destroy();
  engine.destroy();
  assert.equal(closed, 1);
  assert.equal(disconnected, 15); // source, output, gain, analyser, ten EQ filters and headroom
  assert.deepEqual(errors, []);
  for (const key of ['Audio', 'AudioContext', 'AudioWorkletNode'])
    delete global[key];
});
