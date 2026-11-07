const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AudioAnalysis } = require('../src/visualizations/analysis.cjs');
const {
  VisualizationRegistry,
  normalizeSettings,
} = require('../src/visualizations/registry.cjs');
const { bars, waves } = require('../src/visualizations/effects/classic.cjs');
test('analysis samples the shared analyser, smooths by elapsed time, and resets on pause', () => {
  let reads = 0;
  const analyser = {
    frequencyBinCount: 1024,
    fftSize: 2048,
    getByteFrequencyData(a) {
      a.fill(128);
      reads++;
    },
    getByteTimeDomainData(a) {
      a.fill(160);
      reads++;
    },
  };
  const data = new AudioAnalysis();
  data.sample(analyser, true, 1, 1 / 60);
  assert.equal(reads, 2);
  assert.equal(data.energy, 0.75);
  assert.ok(data.bands[0] > 0 && data.bands[0] < 0.51);
  const quiet = data.bands[0];
  data.sample(analyser, true, 2, 1 / 60);
  assert.ok(data.bands[0] > quiet);
  data.sample(analyser, false, 1, 1 / 60);
  assert.equal(reads, 4);
  assert.equal(data.energy, 0);
  assert.ok(data.bands.every((n) => n === 0));
  assert.ok(data.wave.every((n) => n === 128));
});
test('registry rejects duplicate effects and settings reject malformed persisted values', () => {
  const registry = new VisualizationRegistry().register(bars).register(waves);
  assert.throws(() => registry.register(bars));
  assert.equal(registry.list().length, 2);
  assert.deepEqual(normalizeSettings(bars, { preset: 'missing', count: 999 }), {
    preset: 'classic',
    count: 64,
  });
  assert.equal(normalizeSettings(waves, { amplitude: NaN }).amplitude, 1);
  assert.equal(normalizeSettings(bars, null).count, 48);
});
const advanced = ['flow', 'particles', 'geometry', 'tunnel'].map(
  (name) => require(`../src/visualizations/effects/${name}.cjs`)[name],
);
const { palettes } = require('../src/visualizations/registry.cjs');
function drawingContext() {
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get(target, key) {
        if (key in target) return target[key];
        if (key === 'createLinearGradient')
          return () => ({ addColorStop() {} });
        return (...args) => {
          for (const arg of args)
            if (typeof arg === 'number')
              assert.ok(Number.isFinite(arg), `${key} received ${arg}`);
          calls.push([key, ...args]);
        };
      },
      set(target, key, value) {
        target[key] = value;
        return true;
      },
    },
  );
  return { ctx, calls };
}
test('every preset renders finite, bounded geometry and reacts to actual analysis values', () => {
  for (const definition of [bars, waves, ...advanced]) {
    for (const preset of definition.presets) {
      const traces = [];
      for (const level of [0, 0.8]) {
        const { ctx, calls } = drawingContext();
        const instance = definition.create();
        const data = new AudioAnalysis();
        data.bands.fill(level);
        data.wave.fill(128 + Math.round(level * 80));
        data.energy = level;
        data.bass = level;
        data.treble = level;
        const frame = {
          ctx,
          width: 800,
          height: 450,
          data,
          palette: palettes.ice,
          time: 1,
          dt: 1 / 60,
          active: true,
          sensitivity: 1,
          settings: normalizeSettings(definition, { preset: preset.id }),
        };
        for (let i = 0; i < 10; i++) instance.render(frame);
        assert.ok(calls.length < 100_000, `${definition.id}: work is bounded`);
        traces.push(calls);
        instance.reset?.();
        instance.destroy?.();
      }
      assert.notDeepEqual(
        traces[0],
        traces[1],
        `${definition.id}/${preset.id} must react to analysis`,
      );
    }
  }
});
test('particle reset and destruction discard emitted particles', () => {
  const { ctx, calls } = drawingContext();
  const instance = advanced[1].create();
  const data = new AudioAnalysis();
  data.energy = 1;
  const frame = {
    ctx,
    width: 800,
    height: 450,
    data,
    palette: palettes.ice,
    dt: 0.05,
    active: true,
    settings: normalizeSettings(advanced[1]),
  };
  instance.render(frame);
  assert.ok(calls.some((call) => call[0] === 'arc'));
  instance.reset();
  calls.length = 0;
  frame.active = false;
  instance.render(frame);
  assert.equal(calls.length, 0);
  instance.destroy();
  instance.render(frame);
  assert.equal(calls.length, 0);
});
test('animation lifecycle keeps one loop, suspends on pause/hidden views and removes resources', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { pathToFileURL } = require('node:url');
  const frames = new Map();
  let frameId = 0;
  let disconnected = false;
  global.document = new EventTarget();
  document.hidden = false;
  global.devicePixelRatio = 2;
  global.requestAnimationFrame = (callback) => {
    frames.set(++frameId, callback);
    return frameId;
  };
  global.cancelAnimationFrame = (id) => frames.delete(id);
  global.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
    }
    observe() {}
    disconnect() {
      disconnected = true;
    }
  };
  const { ctx } = drawingContext();
  let width = 800;
  let reads = 0;
  const canvas = {
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width, height: 450 }),
  };
  const audio = new EventTarget();
  audio.paused = false;
  audio.ended = false;
  const engine = {
    audio,
    analyser: {
      frequencyBinCount: 1024,
      fftSize: 2048,
      getByteFrequencyData(a) {
        a.fill(120);
        reads++;
      },
      getByteTimeDomainData(a) {
        a.fill(160);
      },
    },
  };
  const source = fs
    .readFileSync('src/visualizations/engine.js', 'utf8')
    .replace(
      /from '(\.\/[^']+)'/g,
      (_, file) =>
        `from '${pathToFileURL(path.resolve('src/visualizations', file)).href}'`,
    );
  const { Visualizations, registry } = await import(
    `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  );
  const step = (time) => {
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback(time);
  };
  const visuals = new Visualizations(canvas, engine);
  assert.equal(frames.size, 1);
  step(100);
  assert.equal(reads, 1);
  assert.equal(frames.size, 1);
  for (const mode of registry.list()) {
    visuals.mode = mode.id;
    assert.equal(frames.size, 1);
  }
  audio.paused = true;
  audio.dispatchEvent(new Event('pause'));
  step(120);
  assert.equal(reads, 1);
  assert.equal(frames.size, 0);
  assert.equal(visuals.analysis.energy, 0);
  audio.paused = false;
  audio.dispatchEvent(new Event('playing'));
  step(140);
  assert.equal(reads, 2);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size, 0);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size, 1);
  width = 0;
  visuals.resize();
  assert.equal(frames.size, 0);
  width = 5000;
  visuals.resize();
  assert.ok(canvas.width * canvas.height <= 2_110_000);
  assert.equal(frames.size, 1);
  visuals.restore({
    mode: 'bad',
    sensitivity: Infinity,
    palette: '__proto__',
    settings: { bars: { count: -999 } },
  });
  assert.equal(visuals.mode, 'bars');
  assert.equal(visuals.palette, 'ice');
  assert.equal(visuals.sensitivity, 1);
  assert.equal(visuals.settings.bars.count, 16);
  visuals.destroy();
  visuals.destroy();
  assert.equal(disconnected, true);
  assert.equal(frames.size, 0);
  audio.dispatchEvent(new Event('play'));
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size, 0);
  for (const key of [
    'document',
    'devicePixelRatio',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'ResizeObserver',
  ])
    delete global[key];
});
test('flowing spectrum interpolation is bounded and continuous at sample boundaries', () => {
  const { spectrumAt } = require('../src/visualizations/effects/spectrum.cjs');
  const bands = new Float32Array(64);
  bands[32] = 1;
  const center = 32 / 63;
  assert.ok(spectrumAt(bands, center) < 1);
  assert.ok(
    Math.abs(
      spectrumAt(bands, center - 0.00001) - spectrumAt(bands, center + 0.00001),
    ) < 0.001,
  );
  assert.equal(spectrumAt(bands, -1), 0);
  assert.equal(spectrumAt(bands, 2), 0);
});
