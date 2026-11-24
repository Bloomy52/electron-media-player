// Small, font-independent controls. Filled transport silhouettes match the
// compact, beveled buttons used by the historical player interfaces.
const shapes = {
  radio:
    '<path d="m5 5 13-3 .5 2L9 6h12v14H3V6h2Zm0 4v8h8V9Zm11 1v2h3v-2Zm0 5v2h3v-2Z"/>',
  skin: '<path d="m8 3 4 3 4-3 7 5-4 5-2-2v10H7V11l-2 2-4-5Z"/>',
  play: '<path d="M7 4.5 20 12 7 19.5Z"/>',
  pause: '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  stop: '<path d="M6 6h12v12H6z"/>',
  previous: '<path d="M4 5h3v14H4zm15 0v14L8 12Z"/>',
  next: '<path d="M17 5h3v14h-3zM5 5l11 7-11 7Z"/>',
  rewind: '<path d="M12 5v14L2 12Zm10 0v14l-10-7Z"/>',
  forward: '<path d="m2 5 10 7-10 7Zm10 0 10 7-10 7Z"/>',
  back: '<path d="m14 5-7 7 7 7 2-2-5-5 5-5Z"/>',
  ahead: '<path d="m10 5 7 7-7 7-2-2 5-5-5-5Z"/>',
  music: '<path d="M9 5v11.2a4 3 0 1 0 2 2.6V9l8-2v7.2a4 3 0 1 0 2 2.6V2Z"/>',
  library: '<path d="M3 4h4v16H3zm6 0h4v16H9zm6 1 4-1 4 15-4 1Z"/>',
  disc: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z"/>',
  device:
    '<rect x="6" y="2" width="12" height="20" rx="2"/><path fill="var(--icon-cutout, #dce7f3)" d="M8 5h8v9H8zm2 12h4v2h-4z"/>',
  guide:
    '<path d="M3 4h8v16H3zm10 0h8v16h-8z"/><path fill="var(--icon-cutout, #dce7f3)" d="M5 7h4v2H5zm10 0h4v2h-4zM5 11h4v2H5zm10 0h4v2h-4z"/>',
  fullscreen:
    '<path d="M3 3h7v2H5v5H3zm11 0h7v7h-2V5h-5zM3 14h2v5h5v2H3zm16 0h2v7h-7v-2h5z"/>',
  volume:
    '<path d="M3 9h4l5-5v16l-5-5H3z"/><path d="M15 8q4 4 0 8m3-11q7 7 0 14" fill="none" stroke="currentColor" stroke-width="2"/>',
  muted:
    '<path d="M3 9h4l5-5v16l-5-5H3z"/><path d="m16 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="2"/>',
};

function icon(name) {
  return `<svg class="player-icon" data-icon="${name}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${shapes[name] || shapes.music}</svg>`;
}

function setIcon(element, name) {
  if (
    element.children.length === 1 &&
    element.firstElementChild?.dataset.icon === name
  )
    return;
  element.innerHTML = icon(name);
}

const symbols = {
  '|◀': 'previous',
  '▶|': 'next',
  '◀◀': 'rewind',
  '▶▶': 'forward',
  '▶': 'play',
  '◀': 'back',
  '■': 'stop',
  Ⅱ: 'pause',
  '♫': 'music',
  '♬': 'music',
  '▥': 'play',
  '▤': 'library',
  '▦': 'library',
  '▣': 'disc',
  '◉': 'disc',
  '◈': 'guide',
  '◌': 'disc',
  '◇': 'guide',
  '▧': 'guide',
  '⛶': 'fullscreen',
};
const pattern = /\|◀|▶\||◀◀|▶▶|[▶◀■Ⅱ♫♬▥▤▦▣◉◈◌◇▧⛶]/g;

function decorateIcons(root) {
  // Replace only text nodes, preserving labels, event handlers and shared DOM.
  const walker = document.createTreeWalker(root, 4);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (
      !node.parentElement.closest(
        'svg, option, script, style, #playlist, #library-list, .track-info, .visual-caption, [data-current-description]',
      )
    )
      nodes.push(node);
  }
  for (const node of nodes) {
    if (!node.textContent.match(pattern)) continue;
    const template = document.createElement('template');
    // The source is UI text, but escape it before inserting SVG markup.
    template.innerHTML = node.textContent
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(pattern, (symbol) => icon(symbols[symbol]));
    node.replaceWith(template.content);
  }
  for (const button of root.querySelectorAll('.historical-navigation button')) {
    const label = button.querySelector('b')?.textContent || '';
    const target = button.querySelector('span');
    if (target && /Device/.test(label)) setIcon(target, 'device');
    else if (target && /Radio/.test(label)) setIcon(target, 'radio');
    else if (target && /Skin/.test(label)) setIcon(target, 'skin');
  }
  for (const button of root.querySelectorAll('[data-command="view-forward"]'))
    setIcon(button, 'ahead');
}

module.exports = { icon, setIcon, decorateIcons };
