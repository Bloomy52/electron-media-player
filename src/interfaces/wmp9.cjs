const { menus, navigation, libraryTree } = require('./chrome.cjs');
module.exports = {
  id: '9',
  label: 'Windows Media Player 9 Series',
  badge: '9 Series',
  template: `<div class="historical-title wmp9-title"><strong><span aria-hidden="true">▶</span> Windows Media Player <small>9 Series</small></strong><div data-slot="generation"></div></div>
    ${menus}
    <div class="wmp9-frame">
      <div class="wmp9-quickbar"><button data-view="now">Now Playing</button><button data-view="library">Media Library</button><button data-command="open">＋ Add music</button><label>Quick Access <select data-quickaccess aria-label="Quick Access track"></select></label></div>
      <div class="wmp9-client">
        ${navigation(
          [
            ['Now Playing', 'now', '▶'],
            ['Media Guide', null, '◈'],
            ['Copy from CD', null, '◉'],
            ['Media Library', 'library', '♫'],
            ['Radio Tuner', null, '◌'],
            ['Copy to CD or Device', null, '▣'],
            ['Premium Services', null, '◇'],
            ['Skin Chooser', null, '▧'],
          ],
          'wmp9-tasks',
        )}
        <main><div data-slot="now"></div><div data-slot="library"></div><div data-slot="playlist"></div></main>
      </div>
      <div class="wmp9-console"><div data-slot="seek"></div><div class="wmp9-controls"><div data-slot="transport"></div><div data-slot="volume"></div><div class="scan-controls"><button data-command="rewind" aria-label="Seek back five seconds">◀◀</button><button data-command="forward" aria-label="Seek forward five seconds">▶▶</button><button data-command="mute" aria-label="Toggle mute" aria-pressed="false">Mute</button></div><div data-slot="track"></div></div></div>
    </div><div data-slot="status"></div>`,
  libraryTemplate: `<div data-slot="libraryHeading"></div><div class="library-commandbar"><button data-command="open">Add to Library…</button><label>Search <input type="search" data-library-search aria-label="Search Media Library" placeholder="Title, artist or album" /></label></div><div class="library-browser">${libraryTree}<div class="library-results"><div data-slot="libraryList"></div></div></div>`,
};
