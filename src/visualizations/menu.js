// Original host chrome inspired by WMP's cascading family / preset menus.
export function setupVisualizationMenu(visuals, select, wake) {
  const $ = (id) => document.getElementById(id);
  const menu = $('visual-menu'),
    toggle = $('visual-menu-toggle');
  let familyId;
  const stage = $('visual-stage');
  function place() {
    const bar = toggle.parentElement;
    const top = bar.offsetTop + bar.offsetHeight + 8;
    const available = Math.max(60, stage.clientHeight - top - 8);
    menu.style.top = `${top}px`;
    menu.style.maxHeight = `${available}px`;
    for (const column of menu.querySelectorAll('[role="menu"]'))
      column.style.maxHeight = `${Math.max(24, available - 64)}px`;
  }
  const resize = new ResizeObserver(() => {
    if (!menu.hidden) place();
  });
  resize.observe(stage);
  const close = (focus = false) => {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (focus) toggle.focus({ preventScroll: true });
  };
  function showPresets(definition) {
    familyId = definition.id;
    for (const button of $('visual-families').querySelectorAll('button'))
      button.setAttribute(
        'aria-expanded',
        String(button.dataset.family === familyId),
      );
    $('visual-presets').setAttribute(
      'aria-label',
      `${definition.label} presets`,
    );
    $('visual-presets').replaceChildren(
      ...definition.presets.map((preset) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.role = 'menuitemradio';
        const checked =
          visuals.mode === definition.id &&
          visuals.settings[visuals.mode]?.preset === preset.id;
        button.setAttribute('aria-checked', String(checked));
        button.textContent = `${checked ? '✓ ' : '  '}${preset.label}`;
        if (preset.implementation)
          button.title = `Upstream implementation group: ${preset.implementation}`;
        button.dataset.preset = preset.id;
        button.onclick = () => {
          select(definition.id, preset.id);
          close(true);
        };
        return button;
      }),
    );
  }
  function refresh() {
    const definitions = visuals.registry.list();
    $('visual-menu-era').textContent =
      visuals.scope === 'all'
        ? 'All versions'
        : `WMP ${visuals.generation === 7 ? '7/7.1' : visuals.generation}`;
    const groups = new Map();
    for (const definition of definitions) {
      if (!groups.has(definition.category)) groups.set(definition.category, []);
      groups.get(definition.category).push(definition);
    }
    const entries = [];
    for (const [category, families] of groups) {
      const heading = document.createElement('div');
      heading.className = 'visual-menu-category';
      heading.textContent = category;
      heading.role = 'presentation';
      entries.push(heading);
      for (const definition of families) {
        const button = document.createElement('button');
        button.type = 'button';
        button.role = 'menuitem';
        button.dataset.family = definition.id;
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-controls', 'visual-presets');
        button.textContent = `${definition.id === visuals.mode ? '✓ ' : ''}${definition.label} ▸`;
        button.title = `${category}${definition.caveat ? ' · ' + definition.caveat : ''}`;
        button.onclick = () => {
          showPresets(definition);
          $('visual-presets').querySelector('button')?.focus();
        };
        button.onfocus = button.onmouseenter = () => showPresets(definition);
        entries.push(button);
      }
    }
    $('visual-families').replaceChildren(...entries);
    showPresets(
      definitions.find((d) => d.id === familyId) || visuals.definition,
    );
  }
  function open() {
    document.dispatchEvent(
      new CustomEvent('player-menu-open', { detail: menu }),
    );
    refresh();
    menu.hidden = false;
    place();
    toggle.setAttribute('aria-expanded', 'true');
    wake();
    $('visual-families')
      .querySelector(`[data-family="${visuals.mode}"]`)
      ?.focus();
  }
  toggle.onclick = () => (menu.hidden ? open() : close(true));
  const outside = (event) => {
    if (!menu.contains(event.target) && !toggle.contains(event.target)) close();
  };
  const key = (event) => {
    if (menu.hidden) return;
    if (event.key === 'Escape' || event.key === 'Tab') {
      close(true);
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    const group = document.activeElement?.closest('[role="menu"]');
    if (!group || !menu.contains(group)) return;
    const buttons = [...group.querySelectorAll('button')];
    const index = buttons.indexOf(document.activeElement);
    let target;
    if (event.key === 'ArrowDown')
      target = buttons[(index + 1) % buttons.length];
    if (event.key === 'ArrowUp')
      target = buttons[(index - 1 + buttons.length) % buttons.length];
    if (event.key === 'Home') target = buttons[0];
    if (event.key === 'End') target = buttons.at(-1);
    if (event.key === 'ArrowRight')
      target =
        $('visual-presets').querySelector('[aria-checked="true"]') ||
        $('visual-presets').querySelector('button');
    if (event.key === 'ArrowLeft')
      target = $('visual-families').querySelector(
        `[data-family="${familyId}"]`,
      );
    if (target) {
      event.preventDefault();
      event.stopPropagation();
      target.focus();
    }
  };
  const otherMenu = (event) => {
    if (event.detail !== menu) close();
  };
  document.addEventListener('player-menu-open', otherMenu);
  menu.addEventListener('keydown', key);
  document.addEventListener('pointerdown', outside);
  return {
    open,
    close,
    refresh,
    get opened() {
      return !menu.hidden;
    },
    destroy() {
      close();
      resize.disconnect();
      document.removeEventListener('player-menu-open', otherMenu);
      toggle.onclick = null;
      menu.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', outside);
      $('visual-families').replaceChildren();
      $('visual-presets').replaceChildren();
    },
  };
}
