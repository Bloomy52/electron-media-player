// One popup at a time, opened by any [data-menu] button. The popup lives inside
// the player so it takes the current interface's style, and its buttons carry
// the same data attributes as every other control.
export function setupPlayerMenus(root, getItems) {
  let active = null;
  const triggers = (trigger) => [
    ...(
      trigger.closest('[data-menubar]') || trigger.parentElement
    ).querySelectorAll('[data-menu]'),
  ];
  const buttons = (list) =>
    [...list.children]
      .map((item) => item.querySelector(':scope > button'))
      .filter((button) => button && !button.disabled);

  function build(items, label) {
    const list = document.createElement('ul');
    list.setAttribute('role', 'menu');
    list.setAttribute('aria-label', label);
    for (const item of items) {
      const entry = document.createElement('li');
      entry.setAttribute('role', 'none');
      if (item.separator) {
        entry.className = 'sep';
        list.append(entry);
        continue;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.textContent = item.label;
      button.disabled = item.disabled === true;
      const checkable = typeof item.checked === 'boolean';
      button.setAttribute('role', checkable ? 'menuitemcheckbox' : 'menuitem');
      if (checkable) button.setAttribute('aria-checked', String(item.checked));
      Object.assign(button.dataset, item.data);
      entry.append(button);
      if (item.items) {
        entry.className = 'sub';
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-expanded', 'false');
        const submenu = build(item.items, item.label);
        submenu.hidden = true;
        entry.append(submenu);
      }
      list.append(entry);
    }
    return list;
  }
  // Keep every popup inside the window, scrolling it when the window is short
  // and shortening its labels when the window is narrow.
  function place(list, left, top) {
    const margin = 4;
    list.style.maxWidth = `${innerWidth - margin * 2}px`;
    list.style.maxHeight = `${innerHeight - margin * 2}px`;
    const { width, height } = list.getBoundingClientRect();
    list.style.left = `${Math.max(margin, Math.min(left, innerWidth - width - margin))}px`;
    list.style.top = `${Math.max(margin, Math.min(top, innerHeight - height - margin))}px`;
  }
  function closeSubmenus(list) {
    for (const submenu of list.querySelectorAll('ul:not([hidden])')) {
      submenu.hidden = true;
      submenu.previousElementSibling.setAttribute('aria-expanded', 'false');
    }
  }
  function openSubmenu(button) {
    const submenu = button.nextElementSibling;
    if (!submenu?.hidden) return submenu;
    closeSubmenus(button.closest('ul'));
    submenu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    const rect = button.getBoundingClientRect();
    const { width } = submenu.getBoundingClientRect();
    const right = rect.right - 3;
    place(
      submenu,
      right + width > innerWidth - 4 && rect.left - width > 0
        ? rect.left - width + 3
        : right,
      rect.top - 3,
    );
    return submenu;
  }
  function close(restoreFocus = false) {
    if (!active) return;
    const { trigger, popup } = active;
    active = null;
    const focused = popup.contains(document.activeElement);
    popup.remove();
    trigger.classList.remove('open');
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && focused) trigger.focus({ preventScroll: true });
  }
  function open(trigger, focus) {
    close();
    const popup = build(
      getItems(trigger.dataset.menu),
      trigger.getAttribute('aria-label') || trigger.textContent.trim(),
    );
    popup.classList.add('menu');
    root.append(popup);
    active = { trigger, popup };
    trigger.classList.add('open');
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-expanded', 'true');
    const rect = trigger.getBoundingClientRect();
    if (trigger.classList.contains('combo'))
      popup.style.minWidth = `${rect.width}px`;
    place(popup, rect.left, rect.bottom);
    document.dispatchEvent(
      new CustomEvent('player-menu-open', { detail: popup }),
    );
    const items = buttons(popup);
    if (focus === 'last') items.at(-1)?.focus();
    else items[0]?.focus();
  }
  function click(event) {
    const trigger = event.target.closest('[data-menu]');
    if (trigger && root.contains(trigger)) {
      if (active?.trigger === trigger) close(true);
      else open(trigger);
      return;
    }
    if (!active) return;
    const button = event.target.closest('button');
    if (!active.popup.contains(event.target)) close();
    else if (button?.nextElementSibling)
      buttons(openSubmenu(button))[0]?.focus();
    // Other items run through the renderer's shared actions, which close the menu.
  }
  function hover(event) {
    if (!active) return;
    const button = event.target.closest('button');
    if (!button) return;
    if (active.popup.contains(button)) {
      if (button.nextElementSibling) openSubmenu(button);
      else closeSubmenus(button.closest('ul'));
      if (!button.disabled) button.focus({ preventScroll: true });
    } else if (
      button.dataset.menu &&
      button !== active.trigger &&
      button.closest('[data-menubar]') &&
      button.closest('[data-menubar]') ===
        active.trigger.closest('[data-menubar]')
    )
      open(button);
  }
  function outside(event) {
    if (
      active &&
      !active.popup.contains(event.target) &&
      !active.trigger.contains(event.target)
    )
      close();
  }
  function otherMenu(event) {
    if (event.detail !== active?.popup) close();
  }
  function key(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!active) {
      const trigger = event.target.closest?.('[data-menu]');
      if (trigger && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault();
        open(trigger, event.key === 'ArrowUp' ? 'last' : 'first');
      }
      return;
    }
    const { trigger, popup } = active;
    if (!popup.contains(event.target) && !trigger.contains(event.target))
      return;
    const list = document.activeElement.closest('ul') || popup;
    const items = buttons(list);
    const index = items.indexOf(document.activeElement);
    const nested = list !== popup;
    if (event.key === 'Tab') {
      close(true);
      return;
    }
    if (event.key === 'Escape') {
      if (nested) {
        const parent = list.previousElementSibling;
        closeSubmenus(parent.closest('ul'));
        parent.focus();
      } else close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next =
        index < 0 && step < 0
          ? items.length - 1
          : (index + step + items.length) % items.length;
      closeSubmenus(list);
      items[next]?.focus();
    } else if (event.key === 'Home') items[0]?.focus();
    else if (event.key === 'End') items.at(-1)?.focus();
    else if (
      event.key === 'ArrowRight' &&
      document.activeElement.nextElementSibling &&
      popup.contains(document.activeElement)
    )
      buttons(openSubmenu(document.activeElement))[0]?.focus();
    else if (event.key === 'ArrowLeft' && nested) {
      const parent = list.previousElementSibling;
      closeSubmenus(parent.closest('ul'));
      parent.focus();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const peers = triggers(trigger);
      const step = event.key === 'ArrowRight' ? 1 : -1;
      open(
        peers[(peers.indexOf(trigger) + step + peers.length) % peers.length],
      );
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }
  const dismiss = () => close();
  document.addEventListener('click', click);
  document.addEventListener('pointerdown', outside);
  document.addEventListener('player-menu-open', otherMenu);
  root.addEventListener('pointerover', hover);
  root.addEventListener('keydown', key);
  window.addEventListener('blur', dismiss);
  window.addEventListener('resize', dismiss);
  return {
    close,
    get opened() {
      return !!active;
    },
    destroy() {
      close();
      document.removeEventListener('click', click);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('player-menu-open', otherMenu);
      root.removeEventListener('pointerover', hover);
      root.removeEventListener('keydown', key);
      window.removeEventListener('blur', dismiss);
      window.removeEventListener('resize', dismiss);
    },
  };
}
