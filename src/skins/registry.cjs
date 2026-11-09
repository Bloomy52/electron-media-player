// Original layouts; no Microsoft skin assets or executable skin imports.
const skins = [
  { id: 'default', label: 'Default interface' },
  { id: 'silver', label: 'Silver Orbit', className: 'skin-silver' },
  { id: 'midnight', label: 'Midnight Console', className: 'skin-midnight' },
];
function skinFor(id) {
  return skins.find((skin) => skin.id === id) || skins[0];
}
const template = `<div class="skin-heading"><div data-slot="generation"></div></div>
<div data-slot="menu"></div><div class="skin-content"><div data-slot="navigation"></div>
<main><div data-slot="now"></div><div data-slot="library"></div><div data-slot="playlist"></div></main></div>
<div data-slot="track"></div><div data-slot="seek"></div><div class="skin-deck"><div data-slot="transport"></div><div data-slot="volume"></div></div><div data-slot="status"></div>`;
module.exports = { skins, skinFor, template };
