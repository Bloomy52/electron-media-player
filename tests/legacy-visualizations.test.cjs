const test = require('node:test');
const assert = require('node:assert/strict');
require('./upstream-loader.cjs');
const { CATALOG } = require('../vendor/wmp-legacy-visualizers/src/catalog.ts');
const {
  PRESETS,
  createEngine,
  makeLevel,
} = require('../vendor/wmp-legacy-visualizers/src/index.ts');
const {
  createPcmSource,
} = require('../vendor/wmp-legacy-visualizers/src/audio/pcm.ts');
const { catalogFor } = require('../src/visualizations/compatibility.cjs');

test('historical catalog selects actual version variants, shared presets, menu ordering and optional labels', () => {
  const get = (version, vis) =>
    catalogFor(CATALOG, PRESETS, version).find((f) => f.vis === vis);
  assert.equal(get(7, 'battery'), undefined);
  assert.equal(get(8, 'alchemy'), undefined);
  assert.equal(get(9, 'musical'), undefined);
  assert.deepEqual(
    catalogFor(CATALOG, PRESETS, 11).map((f) => f.vis),
    ['alchemy', 'bars', 'battery'],
  );
  assert.equal(get(10, 'alchemy').presets[0].id, '2');
  assert.equal(get(11, 'alchemy').presets[0].id, '3');
  assert.equal(get(12, 'alchemy').presets[0].id, '0');
  assert.deepEqual(
    catalogFor(CATALOG, PRESETS, 12).map((f) => f.vis),
    ['alchemy', 'bars', 'battery'],
  );
  assert.deepEqual(
    get(12, 'bars').presets.map((p) => p.id),
    ['0', '1', '2', '3'],
  );
  assert.equal(get(12, 'battery').presets.length, 26);
  assert.deepEqual(
    get(10, 'bars').presets.map((p) => p.id),
    ['10', '5', '6', '11'],
  );
  assert.deepEqual(
    get(11, 'bars').presets.map((p) => p.id),
    ['0', '1', '2', '3'],
  );
  assert.equal(get(10, 'battery').presets.length, 26);
  assert.equal(get(11, 'battery').presets.length, 26);
  assert.ok(
    catalogFor(CATALOG, PRESETS, 11, 'extended').some(
      (f) => f.vis === 'bubbles' && f.category === 'Optional pack',
    ),
  );

  assert.equal(
    catalogFor(CATALOG, PRESETS, 7, 'all').find((f) => f.vis === 'alchemy')
      .category,
    'Bundled in other WMP generations',
  );
  assert.equal(
    catalogFor(CATALOG, PRESETS, 9, 'all').find((f) => f.vis === 'musical')
      .category,
    'Bundled in other WMP generations',
  );
  assert.equal(
    catalogFor(CATALOG, PRESETS, 7, 'all').find((f) => f.vis === 'alchemy')
      .presets[0].implementation,
    'WMP 12',
  );
  assert.equal(get(7, 'bars').presets[0].id, '4');
  assert.deepEqual(
    get(9, 'bars').presets.map((p) => p.id),
    ['8', '5', '6', '9'],
  );
  assert.equal(get(9, 'alchemy').presets[0].id, '1');
  assert.equal(get(8, 'battery').presets.length, 26);
  assert.equal(get(9, 'battery').presets.length, 26);
  assert.equal(get(7, 'musical').presets.length, 20);
  assert.equal(get(7, 'musical').presets.at(-1).label, 'WinMe 3D');
  assert.equal(get(8, 'musical').presets.at(-1).label, 'Ice Crystals');
  assert.equal(get(7, 'ambience').presets.length, 13);
  assert.equal(get(8, 'ambience').presets.length, 14);
  assert.equal(get(8, 'plenoptic').presets.length, 7);
  assert.equal(
    get(8, 'plenoptic').presets.find((p) => p.label === 'Spyro').id,
    '8',
  );
  const extended = catalogFor(CATALOG, PRESETS, 9, 'extended');
  assert.equal(
    extended.find((f) => f.vis === 'goom').category,
    'Third-party add-on',
  );
  assert.equal(
    extended.find((f) => f.vis === 'alchemy3d').category,
    'Optional pack',
  );
  assert.ok(!extended.some((f) => f.vis === 'wm10'));
  assert.equal(catalogFor(CATALOG, PRESETS, 7, 'all').length, CATALOG.length);
});

test('upstream WMP PCM analyzer produces real historical spectrum/wave bytes at arbitrary chunk boundaries', () => {
  for (const build of ['wmp7', 'wmp9']) {
    const source = createPcmSource(48000);
    source.setBuild(build);
    const level = makeLevel();
    source.fill(level);
    assert.ok(level.freq[0].every((x) => x === 0));
    const pcm = new Float32Array(48000 * 2);
    for (let i = 0; i < 48000; i++)
      pcm[i * 2] = pcm[i * 2 + 1] =
        0.6 * Math.sin((i * 2 * Math.PI * 440) / 48000);
    for (let offset = 0; offset < pcm.length; offset += 4096)
      source.push(pcm.subarray(offset, offset + 4096));
    source.fill(level);
    assert.ok(Math.max(...level.freq[0]) > 150);
    assert.ok(level.wave[0].some((x) => x !== 128));
    assert.ok(level.timeStamp > 0);
    assert.deepEqual(level.freq[0], level.freq[1]);
  }
});

function canvas() {
  return {
    width: 160,
    height: 120,
    clientWidth: 160,
    clientHeight: 120,
    getContext(type) {
      return type === '2d'
        ? {
            createImageData: (w, h) => ({
              data: new Uint8ClampedArray(w * h * 4),
            }),
            putImageData() {},
            drawImage() {},
            clearRect() {},
          }
        : null;
    },
  };
}
test('all six initial families render real PCM differently from silence through upstream Canvas fallback', () => {
  global.document = { createElement: () => canvas() };
  const pcm = createPcmSource(48000);
  pcm.setBuild('wmp9');
  const samples = Float32Array.from(
    { length: 96000 },
    (_, i) => 0.8 * Math.sin(((i >> 1) * 2 * Math.PI * 330) / 48000),
  );
  pcm.push(samples);
  const sound = makeLevel();
  pcm.fill(sound);
  sound.state = 2;
  const quiet = makeLevel();
  quiet.state = 2;
  for (const vis of [
    'alchemy',
    'bars',
    'battery',
    'musical',
    'particle',
    'spikes',
  ]) {
    const family = catalogFor(
      CATALOG,
      PRESETS,
      vis === 'musical' ? 8 : 9,
      'all',
    ).find((f) => f.vis === vis);
    const preset =
      vis === 'bars'
        ? 8
        : vis === 'particle'
          ? 2
          : vis === 'alchemy'
            ? 1
            : Number(family.presets[0].id);
    const render = (level) => {
      const engine = createEngine(vis, canvas(), {
        preset,
        scale: 'original',
        options: { foregroundColor: null },
      });
      engine.seed(123);
      let hash = 0;
      for (let i = 0; i < 12; i++) {
        level.timeStamp += 333333;
        const s = engine.render(level);
        for (let p = 0; p < s.px.length; p++)
          hash = (Math.imul(hash, 31) + s.px[p]) | 0;
        engine.present();
      }
      assert.equal(engine.debug().present, '2d');
      return hash;
    };
    assert.notEqual(render(sound), render(quiet), vis + ' must respond to PCM');
  }
  delete global.document;
});
test('stage resizes while the document is hidden are applied once the visualization is drawable again', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { pathToFileURL } = require('node:url');
  global.document = new EventTarget();
  document.hidden = false;
  document.createElement = () => {
    const element = canvas();
    element.style = {};
    element.setAttribute = () => {};
    element.remove = () => {};
    return element;
  };
  global.window = {};
  global.requestAnimationFrame = () => 1;
  global.cancelAnimationFrame = () => {};
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const stage = { clientWidth: 400, clientHeight: 300 };
  const host = { parentElement: stage, after() {} };
  const audio = new EventTarget();
  Object.assign(audio, {
    paused: true,
    ended: false,
    track: null,
    context: { sampleRate: 48000 },
    subscribePCM: () => () => {},
  });
  const source = fs
    .readFileSync('src/visualizations/legacy-engine.js', 'utf8')
    .replace(/from '(\.[^']+)'/g, (_, file) => {
      const resolved = path.resolve('src/visualizations', file);
      return `from '${pathToFileURL(fs.existsSync(resolved) ? resolved : `${resolved}.js`).href}'`;
    });
  const { Visualizations } = await import(
    `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  );
  const visuals = new Visualizations(host, audio);
  const legacy = visuals.legacyCanvas;
  assert.equal(legacy.style.width, '400px');
  // Entering full screen on macOS hides the document while the stage grows.
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  Object.assign(stage, { clientWidth: 1440, clientHeight: 900 });
  visuals.resize();
  assert.equal(legacy.style.width, '400px');
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(
    [
      legacy.style.width,
      legacy.style.height,
      legacy.style.left,
      legacy.style.top,
    ],
    ['1440px', '900px', '0px', '0px'],
  );
  // The same applies when the main process reports the native window hidden/minimized.
  visuals.setWindowVisible(false);
  Object.assign(stage, { clientWidth: 800, clientHeight: 600 });
  visuals.resize();
  visuals.setWindowVisible(true);
  assert.equal(legacy.style.width, '800px');
  visuals.destroy();
});
test('Musical Colors fills its surface at the host render size but pads a full-screen window', () => {
  const { renderSize } = require('../src/visualizations/presentation.cjs');
  let image;
  const surface = (width, height) => ({
    ...canvas(),
    width,
    height,
    getContext: (type) =>
      type === '2d'
        ? {
            createImageData: (w, h) => ({
              width: w,
              height: h,
              data: new Uint8ClampedArray(w * h * 4),
            }),
            putImageData(data) {
              image = data;
            },
            drawImage() {},
            clearRect() {},
          }
        : null,
  });
  global.document = { createElement: () => surface(16, 16) };
  const pcm = createPcmSource(48000);
  pcm.setBuild('wmp7', true);
  pcm.push(
    Float32Array.from(
      { length: 96000 },
      (_, i) => 0.8 * Math.sin(((i >> 1) * 2 * Math.PI * 330) / 48000),
    ),
  );
  const extent = (width, height) => {
    const engine = createEngine('musical', surface(width, height), {
      preset: 0,
      scale: 'original',
    });
    engine.resize(width, height);
    const level = makeLevel();
    pcm.fill(level);
    level.state = 2;
    for (let i = 0; i < 20; i++) engine.render(level);
    engine.present();
    let right = 0,
      bottom = 0;
    for (let y = 0; y < image.height; y++)
      for (let x = 0; x < image.width; x++) {
        const o = (y * image.width + x) * 4;
        if (image.data[o] | image.data[o + 1] | image.data[o + 2]) {
          right = Math.max(right, x + 1);
          bottom = Math.max(bottom, y + 1);
        }
      }
    return [right, bottom];
  };
  // wmpvis.dll leaves a full-screen window black beyond 3x its 350x320 canvas...
  assert.ok(extent(1440, 900)[0] < 1100);
  // ...but fills the host's reduced surface to its edges (the outermost pixel row/column is dark).
  const [width, height] = renderSize('musical', 1440, 900, 'stretch');
  const [right, bottom] = extent(width, height);
  assert.ok(right >= width - 1 && bottom >= height - 1);
});
