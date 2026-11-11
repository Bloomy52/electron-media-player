const { menus, navigation, libraryTree } = require('./chrome.cjs');
module.exports = {
  id: '7',
  label: 'Electron Media Player 7.1',
  badge: '7 / 7.1',
  template: `<div class="historical-title"><strong>Electron Media Player</strong><small>7.1</small><div data-slot="generation"></div></div>
    ${menus}
    <div class="wmp7-housing">
      <div class="wmp7-quickbar"><span>Electron Media</span><button data-view="now" aria-label="Show Now Playing">▥</button><button data-view="library" aria-label="Show Media Library">▤</button><label>Playlist <select data-quickaccess aria-label="Current playlist track"></select></label></div>
      <div class="wmp7-body">
        ${navigation(
          [
            ['Now Playing', 'now', '▥'],
            ['Media Guide', null, '◈'],
            ['CD Audio', null, '◉'],
            ['Media Library', 'library', '▤'],
            ['Radio Tuner', null, '◌'],
            ['Portable Device', null, '▣'],
            ['Skin Chooser', null, '◇'],
          ],
          'wmp7-tasks',
        )}
        <main><div data-slot="now"></div><div data-slot="library"></div><div data-slot="playlist"></div></main>
      </div>
      <div class="wmp7-console"><div class="wmp7-brand">Electron<br><b>Media</b></div><div data-slot="transport"></div><div class="wmp7-readout"><div data-slot="track"></div><div data-slot="seek"></div></div><div data-slot="volume"></div><div class="scan-controls"><button data-command="rewind" aria-label="Seek back five seconds">◀◀</button><button data-command="forward" aria-label="Seek forward five seconds">▶▶</button><button data-command="mute" aria-label="Toggle mute" aria-pressed="false">Mute</button></div></div>
    </div><div data-slot="status"></div>`,
  libraryTemplate: `<div data-slot="libraryHeading"></div><div class="library-commandbar"><button data-command="open">Add music…</button><span>Media Library · Local collection</span></div><div class="library-browser">${libraryTree}<div class="library-results"><div data-slot="libraryList"></div></div></div>`,
};
