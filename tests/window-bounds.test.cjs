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

test('changing window size keeps the center and stays below the screen top', () => {
  assert.deepEqual(recentered(start, { width: 400, height: 420 }), {
    x: 400,
    y: 190,
    width: 400,
    height: 420,
  });
  assert.equal(recentered(start, { width: 400, height: 2000 }).y, 0);
});
