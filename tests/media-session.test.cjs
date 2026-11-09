const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('media-session actions use the shared engine and clean up metadata and handlers', async () => {
  const handlers = new Map();
  const positions = [];
  const previousNavigator = global.navigator;
  const previousMetadata = global.MediaMetadata;
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    value: {
      mediaSession: {
        setActionHandler(action, handler) {
          handlers.set(action, handler);
        },
        setPositionState(state) {
          positions.push(state);
        },
      },
    },
  });
  global.MediaMetadata = class {
    constructor(value) {
      Object.assign(this, value);
    }
  };
  try {
    const source = fs.readFileSync('src/audio/media-session.js', 'utf8');
    const { setupMediaSession } = await import(
      'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
    );
    const engine = new EventTarget();
    Object.assign(engine, {
      track: { title: 'Song', artist: 'Artist', album: 'Album' },
      paused: false,
      currentTime: 5,
      duration: 10,
      pause() {
        this.paused = true;
        this.dispatchEvent(new Event('pause'));
      },
      stop() {
        this.currentTime = 0;
        this.pause();
      },
      seek(value) {
        this.currentTime = value;
      },
    });
    const calls = [];
    const remove = setupMediaSession(engine, {
      play: () => calls.push('play'),
      previous: () => calls.push('previous'),
      next: () => calls.push('next'),
    });
    handlers.get('play')();
    handlers.get('nexttrack')();
    handlers.get('previoustrack')();
    assert.deepEqual(calls, ['play', 'next', 'previous']);
    handlers.get('seekto')({ seekTime: 8 });
    assert.equal(engine.currentTime, 8);
    handlers.get('seekbackward')({ seekOffset: 2 });
    assert.equal(engine.currentTime, 6);
    handlers.get('pause')();
    assert.equal(navigator.mediaSession.playbackState, 'paused');
    assert.equal(navigator.mediaSession.metadata.title, 'Song');
    assert.equal(positions.at(-1).position, 6);
    engine.currentTime = 10;
    engine.dispatchEvent(new Event('ended'));
    assert.equal(navigator.mediaSession.playbackState, 'paused');
    handlers.get('stop')();
    assert.equal(engine.currentTime, 0);
    remove();
    assert.ok([...handlers.values()].every((value) => value === null));
    assert.equal(navigator.mediaSession.metadata, null);
  } finally {
    Object.defineProperty(global, 'navigator', {
      configurable: true,
      value: previousNavigator,
    });
    global.MediaMetadata = previousMetadata;
  }
});
