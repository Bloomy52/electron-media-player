const {
  taskTabs,
  localMusicTree,
  modernMenus,
} = require('./tabbed-chrome.cjs');
module.exports = {
  id: '11',
  label: 'Electron Media Player 11',
  badge: '11',
  template: `<div class="tabbed-title wmp11-title"><div class="explorer-history"><button data-command="view-back" aria-label="Back to previous view">◀</button><button data-command="view-forward" aria-label="Forward to next view">▶</button></div><strong>Electron Media Player <small>11</small></strong><button data-command="classic-menus" aria-label="Show classic menus" aria-pressed="false">Menus ▾</button><div data-slot="generation"></div></div>${modernMenus}${taskTabs(11)}
 <div class="tabbed-client wmp11-client"><main><div data-slot="now"></div><div data-slot="library"></div></main><div class="tabbed-list"><div data-slot="playlist"></div></div></div>
 <div class="wmp11-deck"><div data-slot="seek"></div><div class="wmp11-deck-controls"><div class="wmp11-current"><div class="current-cover" data-current-cover aria-label="Current album artwork"></div><div data-slot="track"></div></div><div class="wmp11-transport-well"><button data-command="stop" aria-label="Stop playback">■</button><div data-slot="transport"></div></div><div class="wmp11-sound"><button data-command="mute" aria-pressed="false" aria-label="Toggle mute">Mute</button><div data-slot="volume"></div><button data-command="fullscreen" aria-label="Full screen visualization">⛶</button></div></div></div><div data-slot="status"></div>`,
  libraryTemplate: `<div class="wmp11-address"><button data-library-group="album" class="music-breadcrumb">♫ Music</button><span aria-hidden="true">›</span><span data-library-breadcrumb>Albums</span><label>Search <input type="search" data-library-search aria-label="Search Media Library" placeholder="Search"></label><button data-command="toggle-list" aria-label="Show or hide list pane" aria-pressed="true">List pane ▸</button></div><div class="library-browser">${localMusicTree}<div class="library-results"><div class="wmp11-library-heading"><h2 data-library-heading>Albums</h2><div><button data-library-group="album">Album tiles</button><button data-library-group="title">Details</button><button data-command="open">Add music…</button></div></div><div data-slot="libraryList"></div></div></div>`,
};
