const c = require('./chrome.cjs');
const t = require('./tabbed-chrome.cjs');
const { icon } = require('./icons.cjs');

const tabs = [
  ['Now Playing', 'data-view="now"'],
  ['Library', 'data-view="library"'],
  ['Playlists', 'data-menu="playlists"'],
  ['Visuals', 'data-menu="families"'],
  ['Equalizer', 'data-command="equalizer"'],
  ['Options', 'data-command="playback-options"'],
];
module.exports = {
  id: '10',
  label: 'Electron Media Player 10',
  badge: '10',
  columns: ['title', 'artist', 'album', 'duration', 'genre'],
  template: `${t.title(c.button('dd', 'down', 'Menus', 'data-menu="all"'))}
    <nav class="tabs" aria-label="Player tasks">${tabs.map(([label, attributes]) => `<button ${attributes}>${label}</button>`).join('')}<div class="stores"><svg viewBox="0 0 60 30" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30C22 28 26 0 60 0V30z"/></svg><button data-menu="versions">Player<br>Version</button></div></nav>
    <div class="band now-only"><strong data-now="title"></strong><span data-now="artist"></span></div>
    <div class="band lib library-only"><button data-command="open">${icon('music')}Add to Library</button><label>${c.search}</label></div>
    <main class="panes">${c.nowView(`<div class="stage">${c.slot('stage', 'visual-stage')}${c.visualRow}</div>`)}${c.libraryView(`<ul class="tree" aria-label="Library categories"><li><button data-view="now">Now Playing</button></li><li class="open">Library<ul><li class="open">${c.groupButton('All Music', 'title')}<ul><li>${c.groupButton('Album Artist', 'artist')}</li><li>${c.groupButton('Album', 'album')}</li><li>${c.groupButton('Genre', 'genre')}</li></ul></li></ul></li><li class="open">My Playlists${c.playlistTree}</li>${c.missingFiles}</ul><div class="ltable">${c.slot('libraryList')}</div>`)}
    <div class="side"><button class="lh" data-menu="playlists">Now Playing List ${icon('down')}</button><div class="info now-only"><div class="cover" data-current-cover></div><span data-now="album"></span></div>${c.queue}<p><span data-queue-count></span>, <span data-queue-total></span></p></div></main>
    <div class="ctl">${c.button('cap l', 'rewind', 'Back five seconds', 'data-command="rewind"')}${c.slot('seek', 'seek')}${c.button('cap r', 'forward', 'Forward five seconds', 'data-command="forward"')}<div class="row">${c.slot('play', 'play')}${c.slot('stop', 'o10')}<i></i>${c.slot('previous', 'o10')}${c.slot('next', 'o10')}<i></i>${c.muteButton('o10')}${c.slot('volume', 'vol')}<div class="lcd">${c.readout}${c.slot('elapsed')}${c.button('lc', 'shuffle', 'Shuffle', 'data-command="shuffle"')}${c.button('lc', 'repeat', 'Repeat', 'data-command="repeat"')}</div>${c.switchButton('o10')}</div></div>`,
};
