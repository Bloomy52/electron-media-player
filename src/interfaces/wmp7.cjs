const c = require('./chrome.cjs');
const { icon, orbitLogo } = require('./icons.cjs');

// Original drawings behind the task labels, in task order.
const tiles = [
  '<path d="M4 6 46 0l8 26L8 34z" fill="#eee" opacity=".5"/><path d="M10 12l34-6M12 18l34-6M14 24l34-6" stroke="#555" stroke-width="3" stroke-dasharray="5 2"/>',
  '<path d="m6 12 24-8 22 9-24 9z" fill="#fff" opacity=".65"/><path d="m6 12 22 10v6L6 18zM28 22l24-9v6l-24 9z" fill="#777"/><path d="m2 23 26 11 20-8" stroke="#eee" stroke-width="4" fill="none" opacity=".6"/>',
  '<ellipse cx="26" cy="22" rx="26" ry="14" fill="#eee" opacity=".5"/><ellipse cx="26" cy="22" rx="7" ry="4" fill="#666"/><path d="M26 22 2 10l8-6z" fill="#fff" opacity=".6"/>',
  '<path d="m8 4 36-2 4 34-36 2z" fill="#eee" opacity=".55"/><path d="m20 11 20-1M20 18l21-1M21 25l21-1M22 32l20-1" stroke="#555" stroke-width="2"/><path d="M13 11h3M13 18h3M14 25h3M15 32h3" stroke="#fff" stroke-width="3"/>',
  '<path d="M0 20q24-24 54 0-28 22-54 0z" fill="#fff" opacity=".6"/><circle cx="27" cy="19" r="9" fill="#666"/><circle cx="24" cy="16" r="3" fill="#fff"/>',
  '<path d="M10 4v31M22 4v31M34 4v31M46 4v31" stroke="#555" stroke-width="3"/><path d="M5 21h10v6H5zM17 9h10v6H17zM29 14h10v6H29zM41 24h10v6H41z" fill="#fff" opacity=".75"/>',
  '<path d="M4 4h30v20H4z" fill="#eee" opacity=".4"/><path d="M12 10h30v20H12z" fill="#ddd" opacity=".75"/><path d="M20 16h30v20H20z" fill="#fff" opacity=".75"/><path d="M4 4h30v4H4zM12 10h30v4H12zM20 16h30v4H20z" fill="#555"/>',
];
// The sculpted housing below the 46px title and menu bars, drawn for the window.
function shell(W, H) {
  const h = H - 46;
  return `<svg class="shell" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" aria-hidden="true"><defs>
  <linearGradient id="m7" x2="0" y2="1"><stop stop-color="#bcbcc5"/><stop offset=".3" stop-color="#acacb6"/><stop offset="1" stop-color="#9c9ca5"/></linearGradient>
  <filter id="n7"><feTurbulence baseFrequency=".8" numOctaves="2"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .55 0 0 0 .5 -.1"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  <filter id="b7"><feGaussianBlur stdDeviation="2.500"/></filter></defs>
  <path d="M0 0h${W}v${h}H0z" fill="#23233a"/>
  <g id="s7"><path d="M6 24Q8 11 26 11H372C390 11 388 2 404 2H${W - 52}Q${W - 8} 2 ${W - 7} 46V${h - 74}C${W - 7} ${h - 28} ${W - 44} ${h - 8} ${W - 84} ${h - 8}H142C100 ${h - 8} 122 ${h - 84} 62 ${h - 100}Q6 ${h - 108} 6 ${h - 122}z" fill="none" stroke="#6b6b80" stroke-width="7" filter="url(#b7)"/>
  <path d="M6 24Q8 11 26 11H372C390 11 388 2 404 2H${W - 52}Q${W - 8} 2 ${W - 7} 46V${h - 74}C${W - 7} ${h - 28} ${W - 44} ${h - 8} ${W - 84} ${h - 8}H142C100 ${h - 8} 122 ${h - 84} 62 ${h - 100}Q6 ${h - 108} 6 ${h - 122}z" fill="url(#m7)"/>
  <path d="M6 24Q8 11 26 11H372C390 11 388 2 404 2H${W - 52}Q${W - 8} 2 ${W - 7} 46V${h - 74}C${W - 7} ${h - 28} ${W - 44} ${h - 8} ${W - 84} ${h - 8}H142C100 ${h - 8} 122 ${h - 84} 62 ${h - 100}Q6 ${h - 108} 6 ${h - 122}z" filter="url(#n7)" opacity=".35"/></g>
  <path d="M96 34H${W - 18}V${h - 92}q-8 22-44 22H214q-24 0-32-22H96z" fill="#3c3c4a" filter="url(#b7)"/>
  <path d="M100 39H${W - 22}V${h - 91}q-10 20-42 20H222q-22 0-32-20H100z" fill="#000"/></svg>`;
}

module.exports = {
  id: '7',
  label: 'Electron Media Player 7.1',
  badge: '7 / 7.1',
  shell,
  columns: ['title', 'artist', 'album', 'duration', 'genre'],
  template: c.classicFrame(`<div class="b7"><div data-shell></div>
    <div class="top7">${c.button('r7', 'eq', 'Equalizer', 'data-command="equalizer"')}${c.button('r7', 'page', 'Show or hide playlist', 'data-command="toggle-list"')}${c.button('r7', 'shuffle', 'Shuffle', 'data-command="shuffle"')}${c.button('r7', 'repeat', 'Repeat', 'data-command="repeat"')}${c.queueCombo()}</div>
    ${c.tasks(c.taskList, tiles)}
    <main class="screen">${c.nowView(`<div class="stage">${c.heading}${c.slot('stage', 'visual-stage')}${c.visualRow}</div><div class="side">${c.queue}<p>Total Time: <span data-queue-total></span></p></div>`)}${c.libraryView(c.darkLibrary())}</main>
    <div class="status"><i>${icon('disc')}</i>${c.readout}${c.slot('elapsed')}</div>
    <div class="ctl">${c.slot('play', 'play')}${c.slot('stop', 'stop')}${c.slot('seek', 'seek')}${c.muteButton('g mute')}${c.slot('volume', 'vol')}${c.slot('previous', 'g g1')}${c.button('g g2', 'back', 'Back five seconds', 'data-command="rewind"')}${c.button('g g3', 'ahead', 'Forward five seconds', 'data-command="forward"')}${c.slot('next', 'g g4')}${c.switchButton('g skin')}</div>
    <div class="logo7">${orbitLogo()}<span>Electron<br>Media</span></div></div>`),
};
