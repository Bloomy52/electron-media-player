# Windows Media Player Reimagined

An Electron desktop music player with original interfaces inspired by Windows Media Player **7/7.1**, **8**, and **9 Series**. It plays local MP3/WAV files and shares one playback engine, session music collection, playlist, and audio-reactive visualization system across all three presentations.

Use **Player version** to switch while music plays. The track, playback position, volume, playlist, and selected visualization remain intact. The selected generation, volume and visualization settings persist between launches. Music files and playlists are session-only.

## Run and develop

Use Node.js compatible with Electron 45 / Forge 8 (Node 22.12 or later) and npm:

```sh
npm ci
npm start
```

Open music with File → Open or drag files onto the player. Play/pause, stop, previous/next, seeking and volume are available in every interface. Double-click a playlist/library track, or focus it and press Enter, to play. The 7/7.1 and 9 interfaces also expose playlist/Quick Access selection, five-second seek buttons, mute, and functional File/View/Play/Tools menus.

WMP 7/7.1 uses a sculpted silver housing, a broad task strip, a separate console/readout, and a category-based library. WMP 9 uses a compact task strip, a Quick Access toolbar, an inline transport deck, and a searchable library with artist/album grouping. WMP 8 retains its existing XP-inspired layout. These are approximations built with original HTML/CSS and symbols, rather than copies of proprietary skins.

Choose a visualization and preset below the canvas; Settings exposes sensitivity, palettes and effect controls. Full screen has an exit button and Escape support. The existing effects are **original audio-reactive visualizations**, not a historically accurate collection for any WMP generation. Generation-specific historical visualizations are deferred.

Renderer changes require View → Reload (native application menu); restart after main/preload/config changes. Do not run Forge development and packaging concurrently because both manage `.webpack/`.

## Checks and packaging

```sh
npm test
npm run lint
npm run package
npm run make
```

`package` creates a local application bundle under `out/`. `make` creates platform installers with the configured Forge makers and requires that platform's packaging tools. Packages are unsigned; Windows execution/installer behavior needs testing on Windows.

For the interface integration check, use a **dedicated player session**:

```sh
npm start -- -- --remote-debugging-port=9223
# In another terminal:
node scripts/interfaces-smoke.cjs
```

The check uses `test_music/Windows Welcome Music.32kHz.wav`. That folder is a local, ignored fixture and is not included in the app. Set `WMP_TEST_MUSIC` to another local MP3/WAV path if needed, and `WMP_TEST_PORT` to change the debugging port. The check reloads the dedicated player, populates its playlist, checks playing/paused switching and shared state, exercises interface controls, and saves screenshots in a temporary directory. It restores saved preferences afterward. It does not preserve an existing session playlist.

## Architecture

- `src/main.js` and `src/preload.js`: native file picker and narrow, validated file-loading IPC; context isolation, sandboxing and disabled renderer Node integration.
- `src/audio/`: one audio element and Web Audio graph; basic metadata parsing.
- `src/library/`: shared playlist and pure library filtering/grouping.
- `src/interfaces/`: generation-specific presentation templates/configuration and a controller that moves the existing shared components without recreating playback or the canvas.
- `src/themes/`: WMP 8 styling and original WMP 7/9 chrome.
- `src/visualizations/`: registry, shared analysis, effects, settings and full-screen controls.
- `src/renderer.js`: shared UI state and command handlers used by all presentations.

No new frameworks or dependencies were added for historical interfaces. Detailed milestone plans, reference notes and verification records are kept in the local `plans/` directory.

## Historical references and limits

The WMP 7 presentation was researched using the [Windows Me screenshot in GUIdebook](https://guidebookgallery.org/screenshots/winme/) and [Microsoft's WMP 7 announcement](https://news.microsoft.com/source/2000/03/27/microsoft-unveils-windows-media-player-7/). WMP 9's task strip and Quick Access arrangement were checked against the annotated screenshot on printed page 137 of the [Olympus DS-50/40/30 manual](https://learnandsupport.getolympus.com/sites/default/files/media/files/2018/03/DS-50_DS-40_DS-30_Instructions_EN.pdf), alongside [Microsoft's WMP 9 announcement](https://news.microsoft.com/source/2002/09/03/microsoft-debuts-new-windows-media-player-9-series-redefining-digital-media-on-the-pc/). Reference images are not distributed with this project.

- WMP 7 and 7.1 share one full-mode interpretation. Original artwork, exact fonts/skin geometry and every historical menu command are not reproduced. Native OS window controls remain.
- Media Guide, radio, CD/device copying, premium services and skins are visible but disabled in the new task strips. No remote services are simulated.
- The library and Now Playing list currently share the session collection. Metadata supports common ID3v1/v2.3/v2.4 tags; unsupported tags and WAV files fall back to filenames. Duration is learned when a track loads.
- Audio is held in memory as local blobs; each file is limited to 200 MB. Only MP3 and WAV are supported.
- WMP 10, 11 and 12 are not implemented. Accurate historical visualizations, saved libraries/playlists and other future features require separate direction.
- macOS arm64 is the locally verified platform. Windows testing, native file-picker interaction and human listening checks remain manual verification items.

See [LICENSE](LICENSE) for the project's MIT license.
