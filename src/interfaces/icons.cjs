// Original, font-independent symbols shared by all player interfaces.
const shapes = {
  play: '<path d="M4 2l10 6-10 6z"/>',
  pause: '<path d="M4 3h3v10H4zM9 3h3v10H9z"/>',
  stop: '<path d="M4 4h8v8H4z"/>',
  previous: '<path d="M3 3h2v10H3zM13 3v10L6 8z"/>',
  next: '<path d="M11 3h2v10h-2zM3 3v10l7-5z"/>',
  rewind: '<path d="M8 3v10L1 8zM15 3v10L8 8z"/>',
  forward: '<path d="M1 3v10l7-5zM8 3v10l7-5z"/>',
  back: '<path d="M12 2v12L3 8z"/>',
  ahead: '<path d="M4 2v12l9-6z"/>',
  viewBack: '<path d="M8 2 2 8l6 6v-4h6V6H8z"/>',
  viewForward: '<path d="M8 2l6 6-6 6v-4H2V6h6z"/>',
  volume:
    '<path d="M1 6h3l4-4v12l-4-4H1z"/><path d="M10 5q2 3 0 6M12 3q4 5 0 10" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  updown: '<path d="m8 2 4 4H4zM8 14l4-4H4z"/>',
  bars: '<path d="M2 9h2v5H2zM5 5h2v9H5zM8 7h2v7H8zM11 2h2v12h-2z"/>',
  eq: '<path d="M3 2h1v12H3zM8 2h1v12H8zM12 2h1v12h-1z"/><path d="M2 9h3v2H2zM7 4h3v2H7zM11 7h3v2h-3z"/>',
  page: '<path d="M3 1h7l3 3v11H3z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 6h6v1H5zM5 8.500h6v1H5zM5 11h6v1H5z"/>',
  star4:
    '<path d="M8 1v14M1 8h14M3 3l10 10M13 3 3 13" stroke="currentColor" stroke-width="1.600"/>',
  fullscreen:
    '<path d="M1 1h5L4.500 2.500 7 5 5 7 2.500 4.500 1 6zM15 15h-5l1.500-1.500L9 11l2-2 2.500 2.500L15 10z"/>',
  switch:
    '<path d="M1 1h9v9H1z" fill="none" stroke="currentColor" stroke-width="1.400"/><path d="M6 6h9v9H6z" fill="none" stroke="currentColor" stroke-width="1.400"/><path d="m4 4 6 6M10 7v3H7" fill="none" stroke="currentColor" stroke-width="1.400"/>',
  shuffle:
    '<path d="M1 4h3l6 8h3M1 12h3l6-8h3M11 2l3 2-3 2M11 10l3 2-3 2" fill="none" stroke="currentColor" stroke-width="1.500"/>',
  repeat:
    '<path d="M12 4a5.500 5.500 0 1 0 1.500 5M12.500 1v4h-4" fill="none" stroke="currentColor" stroke-width="1.600"/>',
  repeatOne:
    '<path d="M8.300 3.800a4.300 4.300 0 1 0 1.200 4.700M8.900 1v3.300H5.600" fill="none" stroke="currentColor" stroke-width="1.500"/><path d="M13 5.500h2V15h-2V8l-1.700.7V6.900z"/>',
  repeatLoop:
    '<path d="M8 8C6.500 5.500 5.500 4.800 4.200 4.800a3.200 3.200 0 0 0 0 6.400C5.500 11.200 6.500 10.500 8 8s2.500-3.200 3.800-3.200a3.200 3.200 0 0 1 0 6.400C10.500 11.200 9.500 10.500 8 8z" fill="none" stroke="currentColor" stroke-width="1.700"/>',
  music:
    '<path d="M6 2l8-1v10a2.500 2 0 1 1-1.500-2V4L7.500 5v7.500A2.500 2 0 1 1 6 10.700z"/>',
  person: '<circle cx="8" cy="5" r="3"/><path d="M2 15q0-6 6-6t6 6z"/>',
  disc: '<path fill-rule="evenodd" d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>',
  tag: '<path d="M1 2h7l7 7-6 6-8-8z"/>',
  list: '<path d="M2 2h12v12H2z" fill="none" stroke="currentColor"/><path d="M6 5l5 3-5 3z"/>',
  photo:
    '<path fill-rule="evenodd" d="M1 3h14v10H1zm1.500 8.500h11L10 6 7 10 5 8z"/>',
  library: '<path d="M1 3h3v11H1zM5 3h3v11H5zM9 4l3-1 3 10-3 1z"/>',
  disk: '<path fill-rule="evenodd" d="M1 1h12l2 2v12H1zm3 1v4h7V2zm0 7v5h8V9z"/>',
  mag: '<circle cx="9.500" cy="6.500" r="4" fill="none" stroke="currentColor" stroke-width="1.800"/><path d="M6.500 9.500 2 14" stroke="currentColor" stroke-width="2.200"/>',
  grid: '<path d="M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z"/>',
  down: '<path d="M3 5h10l-5 6z"/>',
  muted:
    '<path d="M1 6h3l4-4v12l-4-4H1z"/><path d="m10 6 4 4m0-4-4 4" fill="none" stroke="currentColor" stroke-width="1.4"/>',
};

function icon(name) {
  return `<svg class="i" data-icon="${name}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${shapes[name] || shapes.music}</svg>`;
}

function setIcon(element, name) {
  if (
    element.children.length === 1 &&
    element.firstElementChild?.dataset.icon === name
  )
    return;
  element.innerHTML = icon(name);
}

// The application logo: a play symbol with an orbiting electron. The seek
// handle in every interface is the same electron.
const emblem = `<svg class="emblem" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7.500" cy="8.500" r="6.500" fill="#2a57b8" stroke="#e6eeff"/><path d="M5.700 5.500 10.700 8.500l-5 3z" fill="#fff"/><circle cx="13" cy="3" r="2.500" fill="#ff9d3c" stroke="#fff" stroke-width=".8"/></svg>`;
const orbitLogo = (className = '') =>
  `<svg class="orbit ${className}" viewBox="0 0 40 40" aria-hidden="true"><path d="M15.500 12 28 20l-12.500 8z" fill="#fff"/><ellipse cx="20" cy="20" rx="18" ry="8.500" fill="none" stroke="var(--orbit, #c3d4ff)" stroke-width="2.400" transform="rotate(-38 20 20)"/><circle cx="33.600" cy="8.200" r="4" fill="#ff9d3c"/></svg>`;

module.exports = { icon, setIcon, emblem, orbitLogo };
