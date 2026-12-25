// Building blocks for the Explorer-style interfaces, versions 10 to 12.
const c = require('./chrome.cjs');
const { icon, emblem } = require('./icons.cjs');

const title = (extra = '') =>
  `<div class="title">${emblem}<strong>Electron Media Player</strong>${extra}${c.caption()}</div>`;
const historyButtons = `<span class="nav">${c.button('nb', 'viewBack', 'Back to previous view', 'data-command="view-back"')}${c.button('nb f', 'viewForward', 'Forward to next view', 'data-command="view-forward"')}</span>`;
const searchField = `<label>${c.search}${icon('mag')}</label>`;
const branch = (symbol, label, attributes) =>
  `<li><button ${attributes}>${icon(symbol)}${label}</button></li>`;
const groupBranch = (symbol, label, group) =>
  branch(symbol, label, `data-library-group="${group}"`);
const currentTrack = `<div class="cur"><div class="cover" data-current-cover></div>${c.readout}${c.slot('elapsed')}</div>`;
const pill = (previous, next) =>
  `<div class="pill">${c.button('pi', 'shuffle', 'Shuffle', 'data-command="shuffle"')}${c.button('pi', 'repeat', 'Repeat', 'data-command="repeat"')}<i></i>${c.slot('stop', 'pi')}<span class="wing">${c.slot('previous', `wl ${previous}`)}${c.slot('play', 'play')}${c.slot('next', `wr ${next}`)}</span>${c.muteButton('pi')}${c.slot('volume', 'vol')}</div>`;
module.exports = {
  title,
  historyButtons,
  searchField,
  branch,
  groupBranch,
  currentTrack,
  pill,
};
