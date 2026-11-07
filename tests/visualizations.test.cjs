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
