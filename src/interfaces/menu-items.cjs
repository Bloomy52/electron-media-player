// Menu contents, independent of the DOM. Each item names one renderer action.
const separator = { separator: true };
const command = (label, name, extra = {}) => ({
  label,
  data: { command: name },
  ...extra,
});
const view = (label, name, state) => ({
  label,
  data: { view: name },
  checked: state.view === name,
});

const repeatModes = [
  ['off', 'Off'],
  ['all', 'All tracks'],
  ['one', 'One track'],
  ['embedded', 'Embedded loop'],
];

function menuItems(name, state) {
  const versions = state.versions.map(({ id, badge }) => ({
    label: `Version ${badge}`,
    data: { version: id },
    checked: id === state.generation,
  }));
  const families = [
    ...state.families.map(({ id, label }) => ({
      label,
      data: { family: id },
      checked: id === state.family,
    })),
    separator,
    command('Choose a preset…', 'visualizations'),
    command('Visualization options…', 'settings'),
  ];
  const playlists = [
    ...(state.playlists.length
      ? state.playlists.map(({ id, name: label }) => ({
          label,
          data: { playlist: id },
        }))
      : [{ label: 'No saved playlists yet', disabled: true }]),
    separator,
    command('Save or manage playlists…', 'saved-playlists'),
  ];
  const display = state.artworkDisplay
    ? [
        {
          label: 'Album art',
          data: { nowDisplay: 'artwork' },
          checked: state.nowDisplay === 'artwork',
        },
        {
          label: 'Visualization',
          data: { nowDisplay: 'visualization' },
          checked: state.nowDisplay !== 'artwork',
        },
        separator,
      ]
    : [];
  const menus = {
    versions,
    families,
    playlists,
    file: [
      command('Open…', 'open'),
      command('Add folder to library…', 'add-folder'),
      separator,
      command('Save playlist…', 'saved-playlists'),
      command('Clear Now Playing list', 'clear', {
        disabled: !state.hasTracks,
      }),
      separator,
      command('Exit', 'window-close'),
    ],
    view: [
      view('Now Playing', 'now', state),
      view('Media Library', 'library', state),
      separator,
      { label: 'Player version', items: versions },
      { label: 'Visualizations', items: families },
      ...(display.length ? [separator, ...display.slice(0, -1)] : []),
      separator,
      command('Playlist', 'toggle-list', { checked: !state.listHidden }),
      command('Full screen', 'fullscreen'),
    ],
    play: [
      command('Play / Pause', 'play', { disabled: !state.hasTracks }),
      command('Stop', 'stop', { disabled: !state.hasTracks }),
      separator,
      command('Previous', 'previous', { disabled: !state.hasTracks }),
      command('Next', 'next', { disabled: !state.hasTracks }),
      separator,
      command('Shuffle', 'shuffle', { checked: state.shuffle }),
      {
        label: 'Repeat',
        items: repeatModes.map(([mode, label]) => ({
          label,
          data: { repeat: mode },
          checked: mode === state.repeat,
          disabled: mode === 'embedded' && !state.canLoop,
        })),
      },
      separator,
      command('Mute', 'mute', { checked: state.muted }),
    ],
    tools: [
      command('Manage library…', 'manage-library'),
      command('Equalizer…', 'equalizer'),
      command('Visualization options…', 'settings'),
      command('Options…', 'playback-options'),
    ],
    help: [
      command('Player help', 'help'),
      command('About Electron Media Player', 'about'),
    ],
    'now-playing': [
      ...display,
      { label: 'Visualizations', items: families },
      ...(state.compactNow
        ? []
        : [command('Playlist', 'toggle-list', { checked: !state.listHidden })]),
      command('Full screen', 'fullscreen'),
      separator,
      { label: 'Player version', items: versions },
      command('Options…', 'playback-options'),
    ],
    library: [
      command('Add to library…', 'open'),
      command('Add folder to library…', 'add-folder'),
      command('Manage library…', 'manage-library'),
      separator,
      ...[
        ['Songs', 'title'],
        ['Artists', 'artist'],
        ['Albums', 'album'],
        ['Genres', 'genre'],
      ].map(([label, group]) => ({
        label,
        data: { libraryGroup: group },
        checked: state.libraryGroup === group,
      })),
    ],
  };
  // Versions 11 and 12 hide the menu bar, so their view menus lead to it.
  menus.all = ['file', 'view', 'play', 'tools', 'help'].map((key) => ({
    label: key[0].toUpperCase() + key.slice(1),
    items: menus[key],
  }));
  menus['now-playing'].push(separator, { label: 'Menus', items: menus.all });
  menus.library.push(separator, { label: 'Menus', items: menus.all });
  if (!Object.hasOwn(menus, name)) throw new Error(`Unknown menu: ${name}`);
  return menus[name];
}
module.exports = { menuItems };
