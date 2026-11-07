const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('audio engine shares one analyser, clamps seeks, handles failures and cleans up', async () => {
  class FakeAudio extends EventTarget {
    paused = true;
    duration = 10;
    currentTime = 0;
    async play() {
      this.paused = false;
      this.dispatchEvent(new Event('play'));
    }
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event('pause'));
    }
    load() {}
    removeAttribute() {}
  }
  let contexts = 0;
  let resumed = 0;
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
    createAnalyser() {
      return node();
    }
    createMediaElementSource() {
      return node();
    }
    async resume() {
      resumed++;
    }
    async close() {
      closed++;
    }
  };
  const { AudioEngine } = await import(
    `data:text/javascript;base64,${fs.readFileSync('src/audio/engine.js').toString('base64')}`
  );
  const errors = [];
  let changes = 0;
  let ended = 0;
  const engine = new AudioEngine(
    () => changes++,
    (error) => errors.push(error),
    () => ended++,
  );
  engine.load({ url: 'blob:first' }, false);
  await engine.play();
  engine.load({ url: 'blob:second' }, false);
  await engine.play();
  assert.equal(contexts, 1);
  assert.equal(resumed, 2);
  assert.equal(engine.audio.src, 'blob:second');
  engine.seek(99);
  assert.equal(engine.audio.currentTime, 10);
  engine.seek(-1);
  assert.equal(engine.audio.currentTime, 0);
  engine.stop();
  assert.equal(engine.audio.paused, true);
  engine.audio.dispatchEvent(new Event('ended'));
  assert.equal(ended, 1);
  engine.audio.dispatchEvent(new Event('error'));
  assert.match(errors[0], /decoded/);
  engine.audio.play = async () => {
    throw new Error('blocked');
  };
  await engine.play();
  assert.match(errors[1], /blocked/);
  engine.destroy();
  engine.destroy();
  assert.equal(closed, 1);
  assert.equal(disconnected, 2);
  assert.ok(changes > 0);
  delete global.Audio;
  delete global.AudioContext;
});
