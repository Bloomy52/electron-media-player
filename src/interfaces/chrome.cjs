const { icon, emblem } = require('./icons.cjs');

// Building blocks shared by the interface templates. Slots are replaced with the
// player's one set of live controls; `data-class` styles a control in place.
const slot = (name, className = '') =>
  `<span data-slot="${name}" data-class="${className}"></span>`;
const button = (className, symbol, label, attributes) =>
  `<button class="${className}" aria-label="${label}" title="${label}" ${attributes}>${icon(symbol)}</button>`;
const menuButton = (label, menu, className = '') =>
  `<button class="${className}" data-menu="${menu}">${label}</button>`;
const caption = (maximize = true) =>
  `<span class="caps">${['Minimize', maximize && 'Maximize', 'Close']
    .filter(Boolean)
    .map(
      (name) =>
        `<button class="c-${name.toLowerCase()}" data-command="window-${name.toLowerCase()}" aria-label="${name} window"></button>`,
    )
    .join('')}</span>`;
// macOS puts its round buttons at the left of every window, close first.
const macCaption = `<span class="lights">${[
  ['close', 'Close', 'M2.500 2.500l5 5M7.500 2.500l-5 5'],
  ['minimize', 'Minimize', 'M1.800 5h6.400'],
  ['maximize', 'Zoom', 'M5 1.800v6.400M1.800 5h6.400'],
]
  .map(
    ([command, name, path]) =>
      `<button class="l-${command}" data-command="window-${command}" aria-label="${name} window"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="${path}"/></svg></button>`,
  )
  .join('')}</span>`;
const search =
  '<input type="search" data-library-search aria-label="Search Media Library" placeholder="Search">';
const muteButton = (className) =>
  button(className, 'volume', 'Mute', 'data-command="mute"');
const switchButton = (className) =>
  button(
    className,
    'switch',
    'Switch between Now Playing and Library',
    'data-command="switch-view"',
  );
const readout =
  '<span class="line"><span data-track-line></span></span>' + slot('status');
const heading =
  '<div class="np"><span data-now="artist"></span><strong data-now="title"></strong></div>';
const visualRow = `<div class="visrow">${button('vb', 'star4', 'Visualizations', 'data-command="visualizations"')}${button('vb', 'back', 'Previous preset', 'data-command="preset-previous"')}${button('vb', 'ahead', 'Next preset', 'data-command="preset-next"')}<span data-visual-label></span>${button('vb full', 'fullscreen', 'Full screen', 'data-command="fullscreen"')}</div>`;
const queue = `<div class="queue">${slot('playlist', 'pl')}${slot('queuePages', 'library-page')}${slot('empty', 'queue-empty')}</div>`;
const queueCombo = (symbol = 'page') =>
  `<button class="combo" data-menu="playlists" aria-label="Choose a playlist">${icon(symbol)}<span data-queue-name></span><i>${icon('down')}</i></button>`;

const taskList = [
  ['Now<br>Playing', 'data-view="now"'],
  ['Media<br>Library', 'data-view="library"'],
  ['Add<br>Music', 'data-command="open"'],
  ['My<br>Playlists', 'data-menu="playlists"'],
  ['Visual<br>Effects', 'data-menu="families"'],
  ['Graphic<br>Equalizer', 'data-command="equalizer"'],
  ['Version<br>Chooser', 'data-menu="versions"'],
];
const tasks = (list = taskList, art = []) =>
  `<nav class="tasks" aria-label="Player tasks">${list
    .map(
      ([label, attributes], index) =>
        `<button ${attributes}>${art[index] ? `<svg viewBox="0 0 88 39" aria-hidden="true">${art[index]}</svg>` : ''}<span>${label}</span></button>`,
    )
    .join('')}</nav>`;

// The Windows 2000 title bar and menu bar around versions 7 and 9.
const classicFrame = (body) =>
  `<div class="t2k"><div class="t2k-title">${emblem}<strong>Electron Media Player</strong>${caption()}</div><div class="t2k-menu" data-menubar>${['File', 'View', 'Play', 'Tools', 'Help'].map((name) => menuButton(`<u>${name[0]}</u>${name.slice(1)}`, name.toLowerCase())).join('')}</div></div>${body}`;

const treeButton = (label, attributes) =>
  `<button ${attributes}>${label}</button>`;
const groupButton = (label, group) =>
  treeButton(label, `data-library-group="${group}"`);
const missingFiles = `<li>${treeButton('Missing Files', 'data-command="missing-files"')}</li>`;
const playlistTree = '<ul data-playlist-tree></ul>';
const darkLibrary = (bar) =>
  `<div class="dlib">${bar || `<div class="dbar"><button data-command="saved-playlists">${icon('list')}New playlist</button><button data-command="open">${icon('music')}Add to library</button><button data-command="manage-library">${icon('tag')}Manage library</button><label>${icon('mag')}${search}</label></div>`}<div class="dpanes"><ul class="tree" aria-label="Library categories"><li class="open">Media Library<ul><li class="open">Audio<ul><li>${groupButton('All Audio', 'title')}</li><li>${groupButton('Album', 'album')}</li><li>${groupButton('Artist', 'artist')}</li><li>${groupButton('Genre', 'genre')}</li></ul></li><li class="open">My Playlists${playlistTree}</li>${missingFiles}</ul></li></ul><div class="dtable">${slot('libraryList')}</div></div></div>`;

const nowView = (content) => `<section id="now-view">${content}</section>`;
const libraryView = (content) =>
  `<section id="library-view" hidden>${content}</section>`;

module.exports = {
  slot,
  button,
  menuButton,
  caption,
  macCaption,
  search,
  muteButton,
  switchButton,
  readout,
  heading,
  visualRow,
  queue,
  queueCombo,
  taskList,
  tasks,
  classicFrame,
  groupButton,
  missingFiles,
  playlistTree,
  darkLibrary,
  nowView,
  libraryView,
};
