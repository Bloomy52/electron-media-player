const c = require('./chrome.cjs');
const t = require('./tabbed-chrome.cjs');
const { icon } = require('./icons.cjs');

module.exports = {
  id: '12',
  label: 'Electron Media Player 12',
  badge: '12',
  albumLayout: true,
  // Now Playing is a separate, smaller window in this version.
  compactNow: true,
  columns: ['number', 'title', 'duration', 'genre', 'artist'],
  template: `${t.title()}
    <main class="body12">${c.nowView(`${c.slot('stage', 'visual-stage')}<div class="meta"><strong data-now="title"></strong><span data-now="artist"></span><span data-now="album"></span></div><div class="now-tools">${c.button('tolib', 'star4', 'Now Playing options', 'data-menu="now-playing"')}${c.button('tolib', 'grid', 'Switch to Library', 'data-view="library"')}</div>`)}${c.libraryView(`<div class="left12"><div class="addr">${t.historyButtons}<b>▸</b><button data-library-group="title">Library</button><b>▸</b><button data-library-group="title">Music</button><b>▸</b><strong data-library-heading></strong></div>
    <div class="cmd" data-menubar>${c.menuButton(`Organize ${icon('down')}`, 'all')}${c.menuButton(`Version ${icon('down')}`, 'versions')}<button data-command="saved-playlists">Create playlist</button><span></span>${c.button('ab', 'grid', 'Switch between songs and album covers', 'data-command="toggle-albums"')}${t.searchField}</div>
    <div class="lp"><ul class="tree ic" aria-label="Library navigation">${t.groupBranch('library', 'Library', 'title')}<li class="open">${icon('list')}Playlists${c.playlistTree}</li><li class="open">${icon('music')}Music<ul>${t.groupBranch('person', 'Artist', 'artist')}${t.groupBranch('disc', 'Album', 'album')}${t.groupBranch('tag', 'Genre', 'genre')}</ul></li></ul>${c.slot('libraryList')}</div></div>
    <div class="side"><div class="ptabs"><button class="on" data-command="show-list">Play</button><button data-menu="families">Visuals</button><button data-command="equalizer">Equalizer</button></div><div class="pcmd"><button data-command="saved-playlists">${icon('disk')}Save list</button><button data-command="clear">Clear list</button></div><div class="pinfo"><div class="cover" data-current-cover></div><div><strong data-now="title"></strong><span data-now="album"></span><em data-now="artist"></em></div></div><div class="pname"><em data-queue-name></em></div>${c.queue}<p><span data-queue-count></span>, <span data-queue-total></span></p></div>`)}</main>
    <div class="ctl">${c.slot('seek', 'seek')}<div class="row">${t.currentTrack}${t.pill('double', 'double')}<div class="end">${c.button('eb now-only', 'fullscreen', 'Full screen', 'data-command="fullscreen"')}${c.button('eb library-only', 'switch', 'Switch to Now Playing', 'data-view="now"')}</div></div></div>`,
};
