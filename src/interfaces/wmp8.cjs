module.exports = {
  id: '8',
  label: 'Electron Media Player 8',
  badge: '8',
  template: `<div data-slot="header"></div><div data-slot="menu"></div>
    <div class="workspace"><div data-slot="navigation"></div><main>
      <div data-slot="now"></div><div data-slot="library"></div><div data-slot="playlist"></div>
    </main></div>
    <div data-slot="track"></div><div data-slot="seek"></div><div data-slot="footer"></div><div data-slot="status"></div>`,
};
