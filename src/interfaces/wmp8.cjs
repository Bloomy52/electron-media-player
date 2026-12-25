const c = require('./chrome.cjs');
const { icon, orbitLogo } = require('./icons.cjs');

// The frameless outline. The window is transparent, so this is its real shape.
function shell(W, H) {
  const sb = H - 57;
  // The lower edge stays outside the screen's rounded corner, so blue frames it.
  const edge = `H152C116 ${H - 1} 106 ${H - 20} 86 ${H - 42}`;
  const pod = `M86 ${sb - 12}H104V${sb}H400C366 ${sb + 6} 374 ${H - 1} 332 ${H - 1}${edge}L86 ${H - 42}z`;
  const body = `M.5 50Q.5 41.500 8 41.500H24C62 41 66 18 92 15.500V${sb}H400C366 ${sb + 6} 374 ${H - 1} 332 ${H - 1}${edge}C74 ${H - 55} 68 ${H - 82} 44 ${H - 84.5}L8 ${H - 87}Q.5 ${H - 88} .5 ${H - 96}z`;
  const tab = `M${W - 232} 37.500C${W - 212} 37 ${W - 214} 1 ${W - 190} 1H${W - 9}Q${W - 1} 1 ${W - 1} 9V50H${W - 9}V37.500z`;
  return `<svg class="shell" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>
  <linearGradient id="b8" gradientUnits="userSpaceOnUse" x2="92"><stop stop-color="#5a5ad0"/><stop offset=".05" stop-color="#4a51a2"/><stop offset=".45" stop-color="#5a70b4"/><stop offset=".94" stop-color="#5e7bb7"/><stop offset="1" stop-color="#7fa0e0"/></linearGradient>
  <linearGradient id="p8" x2="0" y2="1"><stop stop-color="#4b5aa0"/><stop offset=".5" stop-color="#5d79b6"/><stop offset=".86" stop-color="#6787c4"/><stop offset="1" stop-color="#5a62e0"/></linearGradient>
  <linearGradient id="t8" x2="0" y2="1"><stop stop-color="#8fb7ff"/><stop offset=".22" stop-color="#6b8fe0"/><stop offset="1" stop-color="#4a5aa8"/></linearGradient>
  <linearGradient id="s8" x2="0" y2="1"><stop stop-color="#8e8e96"/><stop offset=".1" stop-color="#fff"/><stop offset=".45" stop-color="#b4b4bd"/><stop offset="1" stop-color="#84848c"/></linearGradient>
  <linearGradient id="v8" x2="1"><stop stop-color="#8d8d96"/><stop offset=".4" stop-color="#f4f4f8"/><stop offset="1" stop-color="#85858e"/></linearGradient>
  <linearGradient id="g8" x2="0" y2="1"><stop stop-color="#a4a4ad"/><stop offset=".5" stop-color="#b9b9c2"/><stop offset=".85" stop-color="#e6e6ea"/><stop offset="1" stop-color="#7c7c86"/></linearGradient>
  <linearGradient id="j8" gradientUnits="userSpaceOnUse" x1="86" x2="122"><stop stop-color="#5e7bb7"/><stop offset="1" stop-color="#5e7bb7" stop-opacity="0"/></linearGradient></defs>
  <path d="M330 ${sb - 20}H${W - 1}V${H - 40}Q${W - 1} ${H - 31} ${W - 11} ${H - 31}H330z" fill="url(#g8)" data-outline stroke="#74747d"/>
  <path d="M${W - 9} 46h8V${H - 50}h-8z" fill="url(#v8)" data-outline/>
  <path d="M88 15.500H${W - 214}V38H88z" fill="url(#s8)" data-outline/>
  <path d="${body}" fill="url(#b8)" data-outline/><path d="${pod}" fill="url(#p8)" data-outline/><path d="${pod}" fill="url(#j8)"/>
  <path d="${body}" fill="none" stroke="#6a6ae8" stroke-width="1.200" opacity=".8"/>
  <path d="${tab}" fill="url(#t8)" data-outline stroke="#5a78d8" stroke-width=".8"/>
  <path d="M88 37H${W - 9}V${sb - 12}Q${W - 9} ${sb} ${W - 22} ${sb}H100Q88 ${sb} 88 ${sb - 12}z" fill="#000" data-outline/>
  <path d="M88 ${sb - 20.5}H${W - 9}" stroke="#a5a5ae" stroke-width="1.500"/>
  <path d="M88.500 16V${sb - 12}Q88.500 ${sb - 0.5} 100 ${sb - 0.5}" fill="none" stroke="#87a8ee"/>
  <path d="M${W - 14} ${H - 36}l1-1M${W - 10} ${H - 36}l1-1M${W - 10} ${H - 40}l1-1" stroke="#5e5e68" stroke-width="2"/></svg>`;
}

module.exports = {
  id: '8',
  label: 'Electron Media Player 8',
  badge: '8',
  shell,
  columns: ['title', 'artist', 'album', 'duration', 'genre'],
  template: `<div data-shell></div>
    <div class="bar8" data-mac-caption>${c.button('o8 blue', 'updown', 'Menus', 'data-menu="all"')}<span></span>${c.button('o8', 'shuffle', 'Shuffle', 'data-command="shuffle"')}${c.button('o8', 'repeat', 'Repeat', 'data-command="repeat"')}${c.button('o8', 'eq', 'Equalizer', 'data-command="equalizer"')}${c.button('o8', 'page', 'Show or hide playlist', 'data-command="toggle-list"')}</div>
    <div class="tab8">${c.queueCombo()}${c.caption(false)}</div>
    ${c.tasks()}${orbitLogo('logo8')}<span class="grip8" aria-hidden="true"></span>
    <main class="screen">${c.nowView(`<div class="stage">${c.heading}${c.slot('stage', 'visual-stage')}${c.visualRow}</div><div class="side"><h3 data-queue-name></h3>${c.queue}<p>Total Time: <span data-queue-total></span></p></div>`)}${c.libraryView(c.darkLibrary())}</main>
    <div class="status"><i>${icon('play')}</i>${c.readout}${c.slot('elapsed')}</div>
    <div class="ctl">${c.slot('play', 'play')}${c.slot('stop', 'stop')}${c.button('rw', 'rewind', 'Back five seconds', 'data-command="rewind"')}${c.slot('seek', 'seek')}${c.button('ff', 'forward', 'Forward five seconds', 'data-command="forward"')}${c.slot('previous', 'pill p1')}${c.slot('next', 'pill p2')}${c.muteButton('pill p3')}${c.slot('volume', 'vol')}</div>
    ${c.switchButton('o8 mini8')}`,
};
