// Window sizes and resize arithmetic, kept apart from Electron so it can be tested.
const windowSizes = {
  full: {
    initial: { width: 1200, height: 820 },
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

// Keeps the center where it can, but moves the window to fit the display's work area.
// One too big to fit lines up with the top left, so its title bar can be reached.
function recentered(bounds, { width, height }, workArea) {
  const fit = (position, start, room) =>
    Math.max(start, Math.min(Math.round(position), start + room));
  return {
    x: fit(
      bounds.x + (bounds.width - width) / 2,
      workArea.x,
      workArea.width - width,
    ),
    y: fit(
      bounds.y + (bounds.height - height) / 2,
      workArea.y,
      workArea.height - height,
    ),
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

// The starting size, reduced to fit a small screen but never below the minimum.
function startingSize({ initial, minimum }, screen) {
  return {
    width: Math.max(minimum.width, Math.min(initial.width, screen.width)),
    height: Math.max(minimum.height, Math.min(initial.height, screen.height)),
  };
}

module.exports = {
  startingSize,
  windowSizes,
  resizeEdges,
  resizedBounds,
  recentered,
  pointWithin,
};
