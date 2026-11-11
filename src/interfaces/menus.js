// Delegation survives generation changes, which replace the historical chrome.
const hosts =
  '.menubar, .historical-menubar, .task-tabs, .wmp12-library-tools, .wmp12-now-options';
const selector = hosts
  .split(', ')
  .map((host) => `${host} details`)
  .join(', ');
export function setupPlayerMenus(root) {
  const menus = () => [...root.querySelectorAll(selector)];
  const buttons = (menu) => [
    ...menu.querySelectorAll('.menu-popup button:not(:disabled)'),
  ];
  function close(restoreFocus = false, except = null) {
    const opened = menus().filter((menu) => menu.open && menu !== except);
    const focused = opened.find((menu) =>
      menu.contains(document.activeElement),
    );
    for (const menu of opened) menu.open = false;
    if (restoreFocus) (focused || opened[0])?.querySelector('summary')?.focus();
  }
  function place(menu) {
    const popup = menu.querySelector('.menu-popup');
    if (!popup) return;
    const anchor = menu.querySelector('summary').getBoundingClientRect();
    const margin = 8;
    popup.style.maxWidth = `${Math.max(0, innerWidth - margin * 2)}px`;
    popup.style.maxHeight = `${Math.max(0, innerHeight - margin * 2)}px`;
    const rect = popup.getBoundingClientRect();
    const below = innerHeight - anchor.bottom - margin;
    const above = anchor.top - margin;
    const up = below < rect.height && above > below;
    popup.style.maxHeight = `${Math.max(0, up ? above : below)}px`;
    popup.style.left = `${Math.max(margin, Math.min(anchor.left, innerWidth - rect.width - margin))}px`;
    popup.style.top = `${up ? Math.max(margin, anchor.top - Math.min(rect.height, above)) : anchor.bottom}px`;
  }
  function announce(menu) {
    close(false, menu);
    place(menu);
    document.dispatchEvent(
      new CustomEvent('player-menu-open', { detail: menu }),
    );
  }
  function click(event) {
    const menu = event.target.closest(selector);
    if (menu && root.contains(menu) && event.target.closest('summary')) {
      // Place the popup in the same event as opening, before it can be clicked.
      event.preventDefault();
      close(false, menu);
      menu.open = !menu.open;
      if (menu.open) announce(menu);
      return;
    }
    if (!event.target.closest('.menu-popup')) close();
    // Commands inside popups are dispatched by the renderer, then dismissed there.
  }
  function toggle(event) {
    if (event.target.matches(selector) && event.target.open)
      announce(event.target);
  }
  function outside(event) {
    if (!event.target.closest(selector)) close();
  }
  function focus(event) {
    close(false, event.target.closest(selector));
  }
  function otherMenu(event) {
    if (!event.detail?.matches(selector)) close();
  }
  function key(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const menu = event.target.closest(selector);
    if (!menu || !root.contains(menu)) return;
    const summary = menu.querySelector('summary');
    const items = buttons(menu);
    const index = items.indexOf(document.activeElement);
    let target;
    if (event.key === 'Escape' && menu.open) {
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!menu.open) {
        menu.open = true;
        announce(menu);
      }
      target =
        items[
          (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) %
            items.length
        ];
      if (index < 0)
        target = event.key === 'ArrowDown' ? items[0] : items.at(-1);
    } else if ((event.key === 'Home' || event.key === 'End') && menu.open) {
      target = event.key === 'Home' ? items[0] : items.at(-1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const peers = [...menu.closest(hosts).querySelectorAll('details')];
      const next =
        peers[
          (peers.indexOf(menu) +
            (event.key === 'ArrowRight' ? 1 : -1) +
            peers.length) %
            peers.length
        ];
      const wasOpen = menu.open;
      close();
      target = next.querySelector('summary');
      target.focus();
      if (wasOpen) {
        next.open = true;
        announce(next);
      }
    } else return;
    event.preventDefault();
    event.stopPropagation();
    (target || summary).focus();
  }
  const reposition = () =>
    menus()
      .filter((menu) => menu.open)
      .forEach(place);
  document.addEventListener('click', click);
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', focus);
  document.addEventListener('player-menu-open', otherMenu);
  root.addEventListener('keydown', key);
  root.addEventListener('toggle', toggle, true);
  const blur = () => close();
  window.addEventListener('blur', blur);
  window.addEventListener('resize', reposition);
  return {
    close,
    destroy() {
      close();
      document.removeEventListener('click', click);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('player-menu-open', otherMenu);
      root.removeEventListener('keydown', key);
      root.removeEventListener('toggle', toggle, true);
      window.removeEventListener('blur', blur);
      window.removeEventListener('resize', reposition);
    },
  };
}
