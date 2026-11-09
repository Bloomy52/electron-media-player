const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  defaults,
  validateConfiguration,
  parseConfiguration,
  exportConfiguration,
} = require('../src/visualizations/configuration.cjs');
const { skins, skinFor, template } = require('../src/skins/registry.cjs');
const catalog = () => [
  { id: 'legacy:bars', presets: [{ id: '0' }, { id: '1' }], controls: [] },
];
test('Studio configuration round trips all supported host values and presets', () => {
  const input = {
    ...defaults,
    background: '#123456',
    sensitivity: 2,
    pacing: 15,
    presentation: 'aspect',
    scale: 0.5,
    settings: { 'legacy:bars': { preset: '1' } },
  };
  assert.deepEqual(
    parseConfiguration(exportConfiguration(input, catalog), catalog),
    input,
  );
  assert.deepEqual(validateConfiguration(defaults, catalog), defaults);
});
test('untrusted presets reject scripts, prototype keys, unsupported values and excessive files', () => {
  for (const input of [
    null,
    [],
    { ...defaults, script: 'alert(1)' },
    { ...defaults, settings: null },
    { ...defaults, sensitivity: Infinity },
    { ...defaults, pacing: 120 },
    { ...defaults, background: 'url(javascript:alert(1))' },
    { ...defaults, mode: '__proto__' },
    { ...defaults, settings: { 'legacy:bars': { preset: '999' } } },
    { ...defaults, settings: { 'legacy:bars': { script: 'x' } } },
    JSON.parse('{"__proto__":{}}'),
  ]) {
    assert.throws(() => validateConfiguration(input, catalog));
  }
  for (const text of [
    '{',
    'null',
    '[]',
    '{"version":2}',
    'x'.repeat(65537),
    'é'.repeat(40000),
  ])
    assert.throws(() => parseConfiguration(text, catalog));
  assert.equal({}.polluted, undefined);
});
test('custom effect controls validate against supported bounds', () => {
  const custom = () => [
    {
      id: 'custom:flow',
      presets: [{ id: 'one' }],
      controls: [{ key: 'speed', min: 1, max: 5, default: 2 }],
    },
  ];
  const value = {
    ...defaults,
    scope: 'all',
    mode: 'custom:flow',
    settings: { 'custom:flow': { preset: 'one', speed: 4 } },
  };
  assert.equal(
    validateConfiguration(value, custom).settings['custom:flow'].speed,
    4,
  );
  value.settings['custom:flow'].speed = 6;
  assert.throws(() => validateConfiguration(value, custom));
});
test('skins are original data-only layouts retaining shared controls and default recovery', () => {
  assert.equal(new Set(skins.map((s) => s.id)).size, 3);
  assert.equal(skinFor('__proto__').id, 'default');
  for (const slot of [
    'transport',
    'volume',
    'seek',
    'track',
    'now',
    'library',
    'playlist',
    'generation',
    'status',
  ])
    assert.ok(template.includes(`data-slot="${slot}"`));
  assert.ok(!/<audio|<canvas|<script/i.test(template));
});
