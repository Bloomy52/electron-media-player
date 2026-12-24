// Window sizes and resize arithmetic, kept apart from Electron so it can be tested.
const windowSizes = {
  full: {
    initial: { width: 1060, height: 740 },
    minimum: { width: 700, height: 545 },
  },
  compact: {
    initial: { width: 400, height: 420 },
    minimum: { width: 340, height: 300 },
  },
};
const resizeEdges = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

// Dragging a left or top edge moves the window, but never past its minimum size.
function resizedBounds(bounds, edge, dx, dy, minimum) {
  const width = Math.max(
    minimum.width,
    bounds.width + (edge.includes('e') ? dx : edge.includes('w') ? -dx : 0),
  );
  const height = Math.max(
    minimum.height,
    bounds.height + (edge.includes('s') ? dy : edge.includes('n') ? -dy : 0),
  );
  return {
    x: edge.includes('w') ? bounds.x + bounds.width - width : bounds.x,
    y: edge.includes('n') ? bounds.y + bounds.height - height : bounds.y,
    width,
    height,
  };
}

function recentered(bounds, { width, height }) {
  return {
    x: Math.round(bounds.x + (bounds.width - width) / 2),
    y: Math.max(0, Math.round(bounds.y + (bounds.height - height) / 2)),
    width,
    height,
  };
}

// Where a screen point falls in the window, from 0 to 1, or null when outside it.
function pointWithin(bounds, { x, y }) {
  const inside =
    x >= bounds.x &&
    y >= bounds.y &&
    x < bounds.x + bounds.width &&
    y < bounds.y + bounds.height;
  return inside
    ? { x: (x - bounds.x) / bounds.width, y: (y - bounds.y) / bounds.height }
    : null;
}

module.exports = {
  windowSizes,
  resizeEdges,
  resizedBounds,
  recentered,
  pointWithin,
};
