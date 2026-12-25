const test = require('node:test');
const assert = require('node:assert/strict');
const {
  wmpDelay,
  presentationRect,
  renderSize,
  nextSelection,
} = require('../src/visualizations/presentation.cjs');
test('WMP adaptive timer keeps eight render costs and budgets slow renderers without changing pixels', () => {
  const history = [];
  for (let i = 0; i < 8; i++) assert.equal(wmpDelay(history, 5), 30);
  assert.equal(wmpDelay(history, 5), 28);
  assert.equal(history.length, 8);
  const slow = Array(8).fill(120);
  assert.equal(wmpDelay(slow, 120), 80);
  assert.equal(wmpDelay(Array(8).fill(1500), 1500), 500);
  assert.equal(wmpDelay(Array(8).fill(25), 25), 16);
});
test('native presentation keeps pixel dimensions while aspect layout letterboxes and stretch fills', () => {
  assert.deepEqual(presentationRect(384, 288, 800, 450, 'native'), {
    width: 384,
    height: 288,
    left: 208,
    top: 81,
  });
  assert.deepEqual(presentationRect(384, 288, 800, 450, 'aspect'), {
    width: 600,
    height: 450,
    left: 100,
    top: 0,
  });
  assert.deepEqual(presentationRect(384, 288, 200, 150, 'native'), {
    width: 384,
    height: 288,
    left: -92,
    top: -69,
  });
  assert.deepEqual(presentationRect(384, 288, 800, 450, 'stretch'), {
    width: 800,
    height: 450,
    left: 0,
    top: 0,
  });
});
test('Musical Colors renders within its 3x canvas limit outside native layout', () => {
  assert.deepEqual(renderSize('musical', 1440, 900, 'stretch'), [1050, 656]);
  assert.deepEqual(renderSize('musical', 1920, 1080, 'aspect'), [1050, 591]);
  assert.deepEqual(renderSize('musical', 800, 600, 'stretch'), [800, 600]);
  assert.deepEqual(renderSize('musical', 1440, 900, 'native'), [1440, 900]);
  assert.deepEqual(renderSize('bars', 1440, 900, 'stretch'), [1440, 900]);
});
test('family and preset navigation wraps in catalog order without inventing names or losing family presets', () => {
  const defs = [
    {
      id: 'bars',
      presets: [{ id: '4' }, { id: '5' }, { id: '6' }, { id: '7' }],
    },
    { id: 'battery', presets: [{ id: '26' }] },
  ];
  assert.deepEqual(nextSelection(defs, 'bars', '4', -1), {
    mode: 'bars',
    preset: '7',
  });
  assert.deepEqual(nextSelection(defs, 'bars', '7', 1), {
    mode: 'bars',
    preset: '4',
  });
  assert.deepEqual(nextSelection(defs, 'bars', '4', -1, true), {
    mode: 'battery',
  });
  assert.deepEqual(nextSelection(defs, 'battery', '26', 1), {
    mode: 'battery',
    preset: '26',
  });
  assert.equal(nextSelection([], 'bars', '4', 1), null);
});

test('Bars fill a large view at a whole-number enlargement and stay native in a small one', () => {
  const { barsSize } = require('../src/visualizations/presentation.cjs');
  assert.deepEqual(barsSize(388, 387, 'stretch'), [388, 387]);
  assert.deepEqual(barsSize(1500, 846, 'stretch'), [375, 212]);
  assert.deepEqual(barsSize(1500, 846, 'native'), [1500, 846]);
  for (let width = 340; width < 4000; width += 7) {
    const [surface] = barsSize(width, 800, 'stretch');
    assert.ok(surface >= 330 && surface <= 660, `${width}: ${surface}`);
  }
  // Half resolution halves the surface again, which must still hold all 50 bars.
  assert.deepEqual(barsSize(1500, 846, 'stretch', 0.5), [750, 423]);
  for (let width = 660; width < 4000; width += 7) {
    const [surface] = barsSize(width, 800, 'stretch', 0.5);
    assert.ok(surface / 2 >= 330, `${width}: ${surface}`);
  }
});
