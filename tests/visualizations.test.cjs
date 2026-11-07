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
