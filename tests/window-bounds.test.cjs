const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  windowSizes,
  resizeEdges,
  resizedBounds,
  recentered,
} = require('../src/window-bounds.cjs');
const start = { x: 100, y: 50, width: 1000, height: 700 };
const minimum = windowSizes.full.minimum;

test('dragging an edge moves only that edge', () => {
  assert.deepEqual(resizedBounds(start, 'se', 20, 30, minimum), {
    ...start,
    width: 1020,
    height: 730,
  });
  assert.deepEqual(resizedBounds(start, 'nw', 20, 30, minimum), {
    x: 120,
    y: 80,
    width: 980,
    height: 670,
  });
  assert.deepEqual(resizedBounds(start, 'e', 20, 30, minimum), {
    ...start,
    width: 1020,
  });
});

test('no edge can shrink the window below its minimum or push it along', () => {
  for (const edge of resizeEdges) {
    const inward = [
      edge.includes('w') ? 5000 : -5000,
      edge.includes('n') ? 5000 : -5000,
    ];
    const bounds = resizedBounds(start, edge, ...inward, minimum);
    assert.ok(bounds.width >= minimum.width, edge);
    assert.ok(bounds.height >= minimum.height, edge);
    if (edge.includes('w'))
      assert.equal(bounds.x + bounds.width, start.x + start.width);
    if (edge.includes('n'))
      assert.equal(bounds.y + bounds.height, start.y + start.height);
  }
});

test('changing window size keeps the center where the new size fits', () => {
  const primary = { x: 0, y: 25, width: 1920, height: 1055 };
  assert.deepEqual(recentered(start, { width: 400, height: 420 }, primary), {
    x: 400,
    y: 190,
    width: 400,
    height: 420,
  });
  assert.equal(recentered(start, { width: 400, height: 2000 }, primary).y, 25);
  // A small window in the bottom right corner grows back onto the screen.
  assert.deepEqual(
    recentered(
      { x: 1520, y: 660, width: 400, height: 420 },
      { width: 1200, height: 820 },
      primary,
    ),
    { x: 720, y: 260, width: 1200, height: 820 },
  );
  assert.equal(
    recentered(
      { x: 0, y: 100, width: 400, height: 420 },
      { width: 1200, height: 820 },
      primary,
    ).x,
    0,
  );
});

test('changing window size keeps the window on a display above the main one', () => {
  const above = { x: 0, y: -1080, width: 1920, height: 1080 };
  const bounds = { x: 100, y: -1000, width: 1200, height: 820 };
  const compact = { width: 400, height: 420 };
  assert.deepEqual(recentered(bounds, compact, above), {
    x: 500,
    y: -800,
    ...compact,
  });
  assert.equal(
    recentered(bounds, { width: 400, height: 2000 }, above).y,
    above.y,
  );
});

test('screen points map to window fractions, and outside points to nothing', () => {
  const { pointWithin } = require('../src/window-bounds.cjs');
  const bounds = { x: 100, y: 50, width: 400, height: 200 };
  assert.deepEqual(pointWithin(bounds, { x: 100, y: 50 }), { x: 0, y: 0 });
  assert.deepEqual(pointWithin(bounds, { x: 300, y: 100 }), {
    x: 0.5,
    y: 0.25,
  });
  assert.equal(pointWithin(bounds, { x: 500, y: 100 }), null);
  assert.equal(pointWithin(bounds, { x: 99, y: 100 }), null);
});

test('the starting size shrinks to fit a small screen, down to the minimum', () => {
  const { startingSize, windowSizes } = require('../src/window-bounds.cjs');
  const { full } = windowSizes;
  const start = (width, height) => startingSize(full, { width, height });
  assert.deepEqual(start(1920, 1040), full.initial);
  assert.deepEqual(start(1366, 728), { width: 1200, height: 728 });
  assert.deepEqual(start(640, 400), full.minimum);
});
