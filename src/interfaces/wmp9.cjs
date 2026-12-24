const c = require('./chrome.cjs');
const { icon, orbitLogo } = require('./icons.cjs');

// The swept shell below the 46px title and menu bars, drawn for the window.
function shell(W, H) {
  const h = H - 46;
  return `<svg class="shell" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" aria-hidden="true"><defs>
  <linearGradient id="bg9" x2="0" y2="1"><stop stop-color="#5f6c94"/><stop offset=".07" stop-color="#b9c4de"/><stop offset=".12" stop-color="#8d9cc6"/><stop offset=".88" stop-color="#c3cde6"/><stop offset="1" stop-color="#7d8ab0"/></linearGradient>
  <linearGradient id="sh9" x2="0" y2="1"><stop stop-color="#eef2fd"/><stop offset=".1" stop-color="#c9d6f1"/><stop offset=".8" stop-color="#b3c6ea"/><stop offset=".88" stop-color="#fbfdff"/><stop offset=".94" stop-color="#b5cbec"/><stop offset="1" stop-color="#d3e8fb"/></linearGradient>
  <linearGradient id="wv9" x2="0" y2="1"><stop stop-color="#9fb2ec"/><stop offset=".25" stop-color="#7288d2"/><stop offset="1" stop-color="#5a6db6"/></linearGradient>
  <linearGradient id="ws9" x2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#fafcff"/><stop offset="1" stop-color="#cfd9f0"/></linearGradient>
  <linearGradient id="lg9" x2=".3" y2="1"><stop stop-color="#9ab0e6"/><stop offset=".5" stop-color="#6279c0"/><stop offset="1" stop-color="#4c5fa3"/></linearGradient></defs>
  <path d="M0 0h${W}v${h}H0z" fill="url(#bg9)"/>
  <path d="M5 60V26Q5 16 16 16H${W - 262}C${W - 236} 16 ${W - 240} 8 ${W - 226} 8V50H130C96 50 100 62 78 62z" fill="url(#wv9)"/>
  <path d="M16 17H${W - 262}C${W - 240} 17 ${W - 240} 9 ${W - 228} 8" fill="none" stroke="#c5d2f8" stroke-width="1.500"/>
  <path d="M84 70C88 40 100 34 130 34H${W - 276}C${W - 240} 34 ${W - 246} 4 ${W - 214} 4H${W - 16}Q${W - 5} 4 ${W - 5} 15V${h - 38}Q${W - 5} ${h - 27} ${W - 16} ${h - 27}H398C362 ${h - 27} 366 ${h - 5} 330 ${h - 5}H142C104 ${h - 5} 104 ${h - 52} 84 ${h - 86}z" fill="url(#sh9)" stroke="#fff" stroke-width="1"/>
  <path d="M5 ${h - 92}C30 ${h - 78} 94 ${h - 88} 98 ${h - 24}L5 ${h - 42}z" fill="url(#lg9)"/>
  <path d="M7 62Q7 48 18 48H98V${h - 42}C92 ${h - 84} 40 ${h - 78} 7 ${h - 94}z" fill="url(#ws9)"/>
  <path d="M100 45Q100 37 109 37H${W - 13}V${h - 74}Q${W - 13} ${h - 66} ${W - 22} ${h - 66}H109Q100 ${h - 66} 100 ${h - 74}z" fill="#000"/>
  <path d="M${W - 15} ${h - 8}h2v2h-2zM${W - 10} ${h - 8}h2v2h-2zM${W - 10} ${h - 13}h2v2h-2z" fill="#eef"/></svg>`;
}

const tasks = [
  ...c.taskList.slice(0, 6),
  ['Playback<br>Options', 'data-command="playback-options"'],
  c.taskList[6],
];
const libraryBar = `<div class="dbar"><strong data-library-heading></strong><button data-command="saved-playlists">${icon('list')}Playlists</button><button data-command="open">${icon('music')}Add</button><label>Search ${c.search}</label></div>`;
module.exports = {
  id: '9',
  label: 'Electron Media Player 9',
  badge: '9 Series',
  shell,
  columns: ['title', 'artist', 'album', 'duration', 'genre'],
  template: c.classicFrame(`<div class="b9"><div data-shell></div>
    ${c.button('o9 top', 'updown', 'Menus', 'data-menu="all"')}${c.queueCombo('disc')}
    ${c.tasks(tasks)}<span class="grip9" aria-hidden="true"></span><div class="logo9">${orbitLogo()}</div>
    <main class="screen">${c.nowView(`<div class="stage">${c.heading}${c.slot('stage', 'visual-stage')}${c.visualRow}</div><div class="side"><div class="info"><div class="cover" data-current-cover></div><span data-now="album"></span></div>${c.queue}<p>Total Time: <span data-queue-total></span></p></div>`)}${c.libraryView(c.darkLibrary(libraryBar))}</main>
    <div class="status"><i>${icon('play')}</i>${c.readout}${c.slot('elapsed')}</div>
    <div class="ctl">${c.button('cap l', 'rewind', 'Back five seconds', 'data-command="rewind"')}${c.slot('seek', 'seek')}${c.button('cap r', 'forward', 'Forward five seconds', 'data-command="forward"')}${c.slot('play', 'play')}${c.slot('stop', 'o9 stop')}${c.slot('previous', 'o9 pv')}${c.slot('next', 'o9 nx')}${c.muteButton('o9 mu')}${c.slot('volume', 'vol')}${c.button('o9 sh', 'shuffle', 'Shuffle', 'data-command="shuffle"')}${c.button('o9 rp', 'repeat', 'Repeat', 'data-command="repeat"')}${c.button('o9 eq', 'eq', 'Equalizer', 'data-command="equalizer"')}${c.switchButton('o9 mi')}</div></div>`),
};
