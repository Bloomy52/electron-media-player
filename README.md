# Windows Media Player Reimagined

An Electron desktop music player with original interfaces inspired by Windows Media Player **7/7.1**, **8**, **9 Series**, **10**, **11**, and **12 (Windows 7)**. It plays local MP3, WAV, WMA 1/2, ASF audio, FLAC, Vorbis, AAC, ALAC, AIFF and Opus files and shares one playback engine, session music collection, playlist, and audio-reactive visualization system across all six presentations.

Use **Player version** to switch while music plays. The track, playback position, volume and playlist remain intact. The period catalog adapts to the selected generation; All visualizations preserves the selected effect across generations. The selected generation, volume and visualization settings persist between launches. Music files and playlists are session-only.

Milestone 9 adds original skins and a dedicated Visualization Studio while preserving all six historical interfaces.

Use the top **Skin** selector for **Silver Orbit** (sculpted silver deck) or **Midnight Console** (dark console with a left playlist). Both offer full and compact layouts. Compact keeps transport, seeking, volume and track information; hidden visualization work stops. **Restore default interface**, or **Ctrl+Shift+D**, returns to the selected historical generation. Skin and layout persist. The native window keeps its existing minimum size; compact mode is a small player inside that window.

**Visualization Studio** opens the existing visualization as a live preview of playing music. Choose a catalog, family and preset; adjust picture layout, supported resolution, frame pacing and audio sensitivity. Custom effects also offer palettes and their registered controls. Host background colors surround native/aspect pictures; they do not recolor historical rendering. Fixed-surface engines disable resolution overrides. Authentic/customized host labels identify behavior changes; the pinned historical algorithms remain unchanged.

Studio saves up to 30 named configurations locally; reusing a name replaces it. Load a saved configuration, export it as JSON, or import a previously exported file. Imported files are versioned data only, limited to 64 KiB, with strict field, catalog, preset and numeric validation. Invalid files leave settings intact. Configurations use the current generation's catalog: a period preset unavailable in that generation is rejected; select its original generation or use an unrestricted configuration. **Restore Studio defaults** resets visualization selection, settings and host options. Music and volume are unaffected. Imported Microsoft skin packages, scripts and arbitrary engine options are unsupported.

## Run and develop

Use Node.js 24 or later and npm (locally verified with Node 26):

```sh
npm ci
npm start
```

Open music with File → Open or drag files onto the player. Play/pause, stop, previous/next, seeking and volume are available in every interface. Double-click a playlist/library track, or focus it and press Enter, to play. The historical interfaces also expose playlist/Quick Access selection, five-second seek buttons, mute, and functional File/View/Play/Tools menus.

WMP 7/7.1 uses a sculpted silver housing, a broad task strip, a separate console/readout, and a category-based library. WMP 9 uses a compact task strip, a Quick Access toolbar, an inline transport deck, and a searchable library with artist/album grouping. WMP 8 retains its existing XP-inspired layout. WMP 10 adds metallic-blue task tabs and a tree/detail library. WMP 11 has glossy dark chrome, album tiles/details, Music navigation, tab menus and static Album Art display. WMP 12 has a light Library with Organize and Play/Burn/Sync controls, plus a separate simplified Now Playing surface. Use its lower-right mode button to enter Now Playing and upper-right Library button to return. Unsupported services remain disabled. See [historical interfaces](docs/HISTORICAL-INTERFACES.md) for controls, references and approximations. These are approximations built with original HTML/CSS and symbols, rather than copies of proprietary skins.

Choose a historical family/preset below the canvas (WMP 7–11) or from the Visualizations flyout/right-click menu. Arrows and Alt+Left/Right change families; Alt+Up/Down changes presets. F11 toggles fullscreen, Escape exits. Fullscreen has navigation/settings and idle controls. Settings exposes compatibility, sensitivity, layout, resolution, renderer and pacing; custom effects also have palettes and effect controls. The default catalog follows each selected WMP generation.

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
node scripts/generations-smoke.cjs
node scripts/generation-presets-smoke.cjs
node scripts/studio-smoke.cjs
```

The Studio check also requires `test_music/title.wma` and verifies both native and WASM playback, skin/layout persistence, live preview, named configurations, downloaded exports/imports and invalid files. It writes screenshots/downloads to temporary folders.

The check uses `test_music/Electrodrome.wav`. That folder is a local, ignored fixture and is not included in the app. Set `WMP_TEST_MUSIC` to another local WAV path if needed, and `WMP_TEST_PORT` to change the debugging port. The check reloads the dedicated player, populates its playlist, checks playing/paused switching and shared state, exercises interface controls, and saves screenshots in a temporary directory. It restores saved preferences afterward. It does not preserve an existing session playlist.

## Architecture

- `src/main.js` and `src/preload.js`: native file picker and narrow, validated file-loading IPC; context isolation, sandboxing and disabled renderer Node integration.
- `src/audio/`: one playback facade and Web Audio graph; Chromium decoding with a streaming FFmpeg WASM fallback, bounded PCM worklet, and separate FFprobe metadata worker.
- `src/library/`: shared playlist and pure library filtering/grouping.
- `src/interfaces/`: generation-specific presentation templates/configuration and a controller that moves the existing shared components without recreating playback or the canvas.
- `src/themes/`: styles for all six historical generations.
- `src/skins/`: original skin definitions and full/compact layout styling.
- `src/visualizations/`: registry, shared analysis, effects, Studio/configuration validation, settings and full-screen controls.
- `src/renderer.js`: shared UI state and command handlers used by all presentations.

No new frameworks or dependencies were added for historical interfaces. Detailed milestone plans, reference notes and verification records are kept in `plans/`. The Milestone 9 record describes skin/Studio behavior and verification.

## Expanded audio decoding

Chromium remains the first choice for reliable native formats. The supplied audio-only FFmpeg 5.1.4 WASM core handles fallback decoding in a worker, with continuous PCM sent to an eight-second shared ring and a common AudioWorklet. No whole-track temporary WAV is created and no native decoder executable is required. The core's JS/WASM pair is unchanged. All six interfaces use the same controls, analysis and playback state.

See [audio architecture](docs/AUDIO-ARCHITECTURE.md), the [format matrix](docs/SUPPORTED-FORMATS.md), and [core provenance/licensing](ffmpeg/AUDIT.md). `npm run package` includes local decoder assets and license notices. Development and production use cross-origin isolation for the bounded shared buffer; packaged playback is served from the confined `wmp://app/` origin. Preferences from an older `file://` package are not migrated to this new origin; reselect them once after upgrading. Development preferences retain their existing origin.

Dedicated integration session commands (these replace its session playlist):

```sh
npm start -- -- --remote-debugging-port=9223
# Run checks in another terminal, one at a time:
node scripts/formats-smoke.cjs
node scripts/audio-failures.cjs
node scripts/audio-stress.cjs
node scripts/interfaces-smoke.cjs
```

The format check reads local `test_music/` fixtures. `WMP_TEST_MUSIC_DIR` selects another fixture folder; `WMP_FORCE_WASM=1` exercises fallback decoding even for native formats. The stress check defaults to the supplied `title.wma` for 120 seconds; `WMP_TEST_MUSIC` and `WMP_STRESS_SECONDS` override its input/length. The checks observe actual PCM, analyser output, timing, bounded buffering, cancellation and cleanup. They do not replace a human listening test.

`node scripts/generate-format-fixtures.mjs` uses the supplied WASM encoders and `Electrodrome.wav` to create temporary coverage fixtures, including a 20-minute WMA and a 99 MB lossless WAV. It prints the output folder. WMA 1 encoding is absent in this core; its decoder was tested with a short WMA 1 fixture made using an already-installed development FFmpeg. That executable is neither an app dependency nor included in packages. `node scripts/audit-ffmpeg.mjs` reproduces the read-only core configuration/license audit.

## Historical visualizations

The pinned standalone WMP Legacy Visualizers engine now supplies Alchemy, Ambience, Bars and Waves,
Battery, Musical Colors, Particle, Plenoptic and Spikes. The default catalog selects the built-in families
and preset variants appropriate to WMP 7/7.1, 8, 9, 10, 11 or 12. Musical Colors in 7/7.1 is distribution-dependent.
Settings offers optional packs and an unrestricted **All visualizations** catalog, with third-party
add-ons labeled separately. Existing custom effects remain available there.

The engine uses actual native/WASM PCM through the upstream WMP spectrum analyzer, sharing the existing
audio context. Original rendering dimensions, historical palettes and the adaptive WMP timer are the defaults. Native-pixel, aspect-preserving and stretched output, optional resolution/frame limits and Canvas 2D selection are available. Hidden views/minimized windows suspend visualization work while music continues. See [visualization architecture, catalog and licensing](docs/VISUALIZATIONS.md).
The pinned source and MIT/LGPL notices are bundled locally; no remote assets or upstream player UI are used.

```sh
# With a dedicated player running on debugging port 9223:
node scripts/visualization-refinement-smoke.cjs
node scripts/legacy-visualizations-smoke.cjs
```

This checks live native/WMA rendering, presets, compatibility, fullscreen, resizing and cleanup, and writes
screenshots/performance results to a temporary folder. Windows, actual OS minimize/restore and hours-long/perceptual testing remain manual.

## Historical references and limits

The WMP 7 presentation was researched using the [Windows Me screenshot in GUIdebook](https://guidebookgallery.org/screenshots/winme/) and [Microsoft's WMP 7 announcement](https://news.microsoft.com/source/2000/03/27/microsoft-unveils-windows-media-player-7/). WMP 9's task strip and Quick Access arrangement were checked against the annotated screenshot on printed page 137 of the [Olympus DS-50/40/30 manual](https://learnandsupport.getolympus.com/sites/default/files/media/files/2018/03/DS-50_DS-40_DS-30_Instructions_EN.pdf), alongside [Microsoft's WMP 9 announcement](https://news.microsoft.com/source/2002/09/03/microsoft-debuts-new-windows-media-player-9-series-redefining-digital-media-on-the-pc/). Reference images are not distributed with this project.

- WMP 7 and 7.1 share one full-mode interpretation. Original artwork, exact fonts/skin geometry and every historical menu command are not reproduced. Native OS window controls remain.
- Media Guide, radio, CD/device copying, premium services are visible but disabled in the new task strips. No remote services are simulated.
- The library and Now Playing list currently share the session collection. Metadata is probed separately with FFprobe, including technical fields, tags and bounded JPEG/PNG artwork. Missing tags fall back to filenames.
- Audio is held in memory as local blobs; each file is limited to 200 MB. See the [supported-format matrix](docs/SUPPORTED-FORMATS.md) for verified codecs and unsupported variants.
- Saved libraries/playlists and other future features require separate direction.
- macOS arm64 is the locally verified platform. Windows testing, native file-picker interaction and human listening checks remain manual verification items.

See [LICENSE](LICENSE) for the project's MIT license. The bundled FFmpeg core and its libraries retain their own [notices and license obligations](ffmpeg/AUDIT.md).
