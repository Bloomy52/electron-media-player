const c = require('./chrome.cjs');
const t = require('./tabbed-chrome.cjs');
const { icon } = require('./icons.cjs');

const tabs = [
  ['Now Playing', 'data-view="now"', 'now-playing'],
  ['Library', 'data-view="library"', 'library'],
  ['Playlists', 'data-menu="playlists"'],
  ['Visuals', 'data-menu="families"'],
  ['Equalizer', 'data-command="equalizer"'],
  ['Player Version', 'data-menu="versions"'],
];
const tab = ([label, attributes, menu]) => {
  // View tabs carry a separate arrow; menu tabs show the arrow inside themselves.
  const opensMenu = attributes.startsWith('data-menu');
  return `<span class="tw"><button ${attributes}>${label}${opensMenu ? `<span class="ta">${icon('down')}</span>` : ''}</button>${menu ? `<button class="ta" data-menu="${menu}" aria-label="${label} menu">${icon('down')}</button>` : ''}</span>`;
};
module.exports = {
  id: '11',
  label: 'Electron Media Player 11',
  badge: '11',
  albumLayout: true,
  columns: ['number', 'title', 'duration'],
  template: `${t.title()}
    <nav class="tabs" aria-label="Player tasks">${t.historyButtons}${tabs.map(tab).join('')}</nav>
    <main class="client">${c.nowView(`<div class="stage">${c.slot('stage', 'visual-stage')}</div>`)}${c.libraryView(`<div class="lib"><div class="addr">${icon('music')}<b>▸</b><button data-library-group="title">Music</button><b>▸</b><button data-library-group="title">Library</button><b>▸</b><strong data-library-heading></strong><span></span>${c.button('ab', 'photo', 'Album covers', 'data-library-group="album"')}${c.button('ab', 'grid', 'Song list', 'data-library-group="title"')}${t.searchField}</div><div class="lp"><ul class="tree ic" aria-label="Library navigation"><li class="open">${icon('list')}Playlists<ul>${t.branch('list', '<em>Create Playlist</em>', 'data-command="saved-playlists"')}</ul>${c.playlistTree}</li>${t.branch('play', 'Now Playing', 'data-view="now"')}<li class="open">${icon('music')}Library<ul>${t.groupBranch('person', 'Artist', 'artist')}${t.groupBranch('disc', 'Album', 'album')}${t.groupBranch('music', 'Songs', 'title')}${t.groupBranch('tag', 'Genre', 'genre')}</ul></li></ul>${c.slot('libraryList')}</div></div>`)}
    <div class="side"><div class="big"><div class="cover" data-current-cover></div><strong data-now="title"></strong><span data-now="artist"></span></div><button class="lh" data-menu="playlists">Now Playing ${icon('down')}</button>${c.queue}<button class="save library-only" data-command="saved-playlists">${icon('disk')}Save Playlist</button></div></main>
    <div class="ctl">${c.slot('seek', 'seek')}<div class="row">${t.currentTrack}${t.pill('', '')}<div class="end">${c.button('eb', 'fullscreen', 'Full screen', 'data-command="fullscreen"')}${c.switchButton('eb')}</div></div></div>`,
};
