const edges = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
// Whether anything is drawn at a point. Version 8's outline is its shell; the others
// fill the window apart from their rounded corners.
function isDrawn(root, x, y) {
  const stack = document
    .elementsFromPoint(x, y)
    .filter((element) => !element.classList.contains('resize-handle'));
  if (document.fullscreenElement || stack[0]?.closest('.menu, dialog'))
    return true;
  const outline = root.querySelectorAll('.shell [data-outline]');
  if (!outline.length) return stack.includes(root);
  const point = new DOMPoint(x, y);
  return [...outline].some((path) => path.isPointInFill(point));
}

// The window has no system frame, so the player supplies its own resize edges.
export function setupWindowFrame(root, report) {
  const attempt = (action) =>
    action.catch((error) => report(`Window: ${error.message}`, true));
  const handles = edges.map((edge) => {
    const handle = document.createElement('div');
    handle.className = `resize-handle ${edge}`;
    handle.dataset.persistent = '';
    let frame = null;
    handle.onpointerdown = (event) => {
      if (event.button !== 0) return;
      handle.setPointerCapture(event.pointerId);
      attempt(window.playerWindow.resizeStart(edge));
    };
    handle.onpointermove = (event) => {
      if (!handle.hasPointerCapture(event.pointerId) || frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        attempt(window.playerWindow.resizeMove());
      });
    };
    handle.onlostpointercapture = () => {
      cancelAnimationFrame(frame);
      frame = null;
      attempt(window.playerWindow.resizeEnd());
    };
    return handle;
  });
  root.append(...handles);
  const showActive = () => {
    root.dataset.windowActive = String(document.hasFocus());
  };
  window.addEventListener('focus', showActive);
  window.addEventListener('blur', showActive);
  showActive();
  let through = false;
  let pressed = false;
  let pointer = null;
  // A reload may leave the window ignoring the mouse, so start from a known state.
  attempt(window.playerWindow.clickThrough(false));
  const updateClickThrough = () => {
    // A drag that wanders off the player still belongs to the player.
    if (!pointer || pressed) return;
    const value = !isDrawn(
      root,
      pointer.x * window.innerWidth,
      pointer.y * window.innerHeight,
    );
    if (value === through) return;
    through = value;
    root.dataset.clickThrough = String(value);
    attempt(window.playerWindow.clickThrough(value));
  };
  const release = () => {
    pressed = false;
    updateClickThrough();
  };
  window.addEventListener('pointerdown', () => (pressed = true), true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  // Moving the window by its title bar can swallow the release, so a later move with
  // no button held also ends the drag. A held button alone doesn't start one, because
  // it may belong to a drag from another app whose release never arrives here.
  window.addEventListener(
    'pointermove',
    (event) => {
      if (pressed && event.buttons === 0) release();
    },
    true,
  );
  window.playerWindow.onPointer((x, y) => {
    pointer = { x, y };
    updateClickThrough();
  });
  return {
    minimize: () => attempt(window.playerWindow.minimize()),
    maximize: () => attempt(window.playerWindow.maximize()),
    close: () => attempt(window.playerWindow.close()),
    // Call after the drawn shape changes under a pointer that hasn't moved.
    updateClickThrough,
    compact: (value) => attempt(window.playerWindow.compact(value)),
  };
}
