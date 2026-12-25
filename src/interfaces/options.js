const tabs = [
  ['playback', 'Playback'],
  ['library', 'Library'],
  ['playlists', 'Playlists'],
  ['visualizations', 'Visualizations'],
  ['equalizer', 'Equalizer'],
];
// Settings the original players kept in dialogs. Pages keep their live controls
// here, so switching interfaces never recreates them.
export function setupOptionsDialog(dialog, pages) {
  const list = dialog.querySelector('.options-tabs');
  const actions = dialog.querySelector('.options-actions');
  const page = (id) => dialog.querySelector(`[data-options-page="${id}"]`);
  for (const [id, content] of Object.entries(pages)) {
    content.dataset.optionsPage = id;
    actions.before(content);
  }
  for (const [id, label] of tabs) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = `options-tab-${id}`;
    tab.dataset.optionsTab = id;
    tab.textContent = label;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `options-page-${id}`);
    list.append(tab);
    page(id).id = `options-page-${id}`;
    page(id).setAttribute('role', 'tabpanel');
    page(id).setAttribute('aria-labelledby', tab.id);
  }
  function show(id) {
    for (const tab of list.children) {
      const selected = tab.dataset.optionsTab === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      page(tab.dataset.optionsTab).hidden = !selected;
    }
    // Fullscreen borrows these settings and folds them away when it returns them.
    if (id === 'visualizations')
      dialog.querySelector('#visual-settings').open = true;
  }
  dialog.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-options-tab]');
    if (tab) show(tab.dataset.optionsTab);
    else if (event.target.closest('[data-options-close]')) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    // Keep player shortcuts such as Space out of the open dialog.
    event.stopPropagation();
    if (!event.target.matches('[data-options-tab]')) return;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const items = [...list.children];
    const next =
      items[(items.indexOf(event.target) + step + items.length) % items.length];
    show(next.dataset.optionsTab);
    next.focus();
  });
  show('playback');
  return {
    open(id) {
      show(id);
      if (!dialog.open) dialog.showModal();
      dialog.querySelector(`[data-options-tab="${id}"]`).focus();
    },
    close: () => dialog.close(),
    isOpen: () => dialog.open,
  };
}
