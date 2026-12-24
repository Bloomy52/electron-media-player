const edges = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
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
  return {
    minimize: () => attempt(window.playerWindow.minimize()),
    maximize: () => attempt(window.playerWindow.maximize()),
    close: () => attempt(window.playerWindow.close()),
    compact: (value) => attempt(window.playerWindow.compact(value)),
  };
}
