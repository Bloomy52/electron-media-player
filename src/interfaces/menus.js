// Delegation survives generation changes, which replace the historical chrome.
const hosts =
  '.menubar, .historical-menubar, .task-tabs, .wmp12-library-tools, .wmp12-now-options';
const selector = hosts
  .split(', ')
  .map((host) => `${host} details`)
  .join(', ');
export function setupPlayerMenus(root) {
  const menus = () => [...root.querySelectorAll(selector)];
  function close(restoreFocus = false, except = null) {
    const opened = menus().filter((menu) => menu.open && menu !== except);
    const focused = opened.find((menu) =>
      menu.contains(document.activeElement),
    );
    for (const menu of opened) menu.open = false;
    if (restoreFocus) (focused || opened[0])?.querySelector('summary')?.focus();
  }
  function click(event) {
    const summary = event.target.closest('summary');
    const menu = summary?.parentElement;
    if (menu?.matches(selector) && root.contains(menu)) {
      // Close peers synchronously, before the browser toggles the clicked summary.
      close(false, menu);
      return;
    }
    // Includes blank bar space and direct buttons such as Help/Create playlist.
    if (!event.target.closest('.menu-popup')) close();
  }
  function toggle(event) {
    // toggle does not bubble; capture also handles keyboard/programmatic opening.
    if (event.target.matches(selector) && event.target.open)
      close(false, event.target);
  }
  document.addEventListener('click', click);
  root.addEventListener('toggle', toggle, true);
  return {
    close,
    destroy() {
      close();
      document.removeEventListener('click', click);
      root.removeEventListener('toggle', toggle, true);
    },
  };
}
