const menus = `<div class="historical-menubar" aria-label="Player menus">
  <details><summary>File</summary><div class="menu-popup"><button data-command="open">Open music…</button><button data-command="clear">Clear Now Playing list</button></div></details>
  <details><summary>View</summary><div class="menu-popup"><button data-view="now">Now Playing</button><button data-view="library">Media Library</button><button data-command="fullscreen">Full screen</button></div></details>
  <details><summary>Play</summary><div class="menu-popup"><button data-command="play">Play / Pause</button><button data-command="stop">Stop</button><button data-command="previous">Previous</button><button data-command="next">Next</button></div></details>
  <details><summary>Tools</summary><div class="menu-popup"><button data-command="settings">Visualization settings</button><button data-command="playback-options">Shuffle, repeat and equalizer…</button></div></details>
  <details><summary>Help</summary><div class="menu-popup"><button data-command="help">Player help</button><button data-command="about">About Windows Media Player Reimagined</button></div></details>
</div>`;
function navigation(items, className) {
  return `<nav class="historical-navigation ${className}" aria-label="Player views">${items.map(([label, view, symbol]) => `<button ${view ? `data-view="${view}"` : 'disabled title="Not implemented in this local music player"'}><span aria-hidden="true">${symbol}</span><b>${label}</b></button>`).join('')}</nav>`;
}
const libraryTree = `<div class="library-tree" aria-label="Music categories"><strong>Media Library</strong><button data-library-group="title">♫ All Music</button><button data-library-group="artist">　Artist</button><button data-library-group="album">　Album</button><button data-library-group="genre">　Genre</button></div>`;
module.exports = { menus, navigation, libraryTree };
