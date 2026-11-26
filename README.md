# Windows Media Player Reimagined

An Electron desktop music player with original interfaces inspired by Windows Media Player **7/7.1**, **8**, **9 Series**, **10**, **11**, and **12 (Windows 7)**. It plays local MP3, WAV, WMA 1/2, ASF audio, FLAC, Vorbis, AAC, ALAC, AIFF and Opus files and shares one playback engine, persistent music library, playback queue, saved playlists, and audio-reactive visualization system across all six presentations.

Use **Player version** to switch while music plays. The track, playback position, volume and playlist remain intact. The period catalog adapts to the selected generation; All visualizations preserves the selected effect across generations. The selected generation, volume and visualization settings persist between launches. Library folders, indexed metadata/artwork, saved playlists, the queue, shuffle/repeat and equalizer settings persist between launches. The queue restores paused; music remains in its original files. Milestone 10 is based on main and does not include the unmerged Milestone 9 skins/Studio branch.

## Run and develop

Use Node.js 24 or later and npm (locally verified with Node 26):

```sh
npm ci
npm start
```

Open music with File → Open or drag files onto the player. Play/pause, stop, previous/next, seeking and volume are available in every interface. Double-click a playlist/library track, or focus it and press Enter, to play. The historical interfaces also expose playlist/Quick Access selection, five-second seek buttons, mute, and functional File/View/Play/Tools menus.

**Help → About Windows Media Player Reimagined** shows the app/runtime versions and selected interface in a themed modal. On macOS, **Electron Media Player → About Electron Media Player** opens this same dialog. Close with OK or Escape; music continues playing. In WMP 10–12, use Ctrl+M to show classic menus (WMP 12: Library view), or use the native application Help menu.

Player menus support Up/Down, Home/End and Left/Right navigation. Escape dismisses a menu and restores focus to its heading; Tab can leave the menu. Popups use the selected interface palette, stay within the window, and dismiss when another menu opens or the window loses focus.

WMP 7/7.1 uses a sculpted silver housing, a broad task strip, a separate console/readout, and a category-based library. WMP 9 uses a compact task strip, a Quick Access toolbar, an inline transport deck, and a searchable library with artist/album grouping. WMP 8 retains its existing XP-inspired layout. WMP 10 adds metallic-blue task tabs and a tree/detail library. WMP 11 has glossy dark chrome, album tiles/details, Music navigation, tab menus and static Album Art display. WMP 12 has a light Library with Organize and Play/Burn/Sync controls, plus a separate simplified Now Playing surface. Use its lower-right mode button to enter Now Playing and upper-right Library button to return. Unsupported services remain disabled. See [historical interfaces](docs/HISTORICAL-INTERFACES.md) for controls, references and approximations. These are approximations built with original HTML/CSS and symbols, rather than copies of proprietary skins.

Choose a historical family/preset below the canvas (WMP 7–11) or from the Visualizations flyout/right-click menu. Arrows and Alt+Left/Right change families; Alt+Up/Down changes presets. F11 toggles fullscreen, Escape exits. Fullscreen has navigation/settings and idle controls. Settings exposes compatibility, sensitivity, layout, resolution, renderer and pacing; custom effects also have palettes and effect controls. The default catalog follows each selected WMP generation.

Renderer changes require View → Reload (native application menu); restart after main/preload/config changes. Do not run Forge development and packaging concurrently because both manage `.webpack/`.

## Library and playback

In **Media Library**, choose **Add music folder…** for recursive scanning. Open/drop also adds persistent file references. **Refresh** finds new/changed/missing files; **Rescan metadata** rehashes and reprobes known music. **Cancel scan** stops traversal and metadata work; Refresh resumes unfinished indexing. Symbolic links inside scanned folders are skipped. Scans do not move, alter or delete music files.

Search title, artist, album or genre, organize by artist/album/genre, and choose ascending/descending sorting. **Show** filters exact duplicate copies, missing files or unreadable files. Duplicate detection compares SHA-256 file contents, rather than assuming equal titles mean equal recordings; copies remain visible with their own locations. Restore a missing file at its original path and Refresh. Unreadable/unsupported files display an error instead of pretending they can play. Embedded JPEG/PNG artwork is indexed and cached locally.

The library and queue are separate. Double-click/Enter plays a library track, **+** adds it to the queue, and **Play displayed music** or **Add displayed music to queue** uses the current search/filter/album selection. Queue arrows reorder entries while preserving the active occurrence; **×** removes a queue entry. **Clear list** clears only the queue. Large lists use pages (150 songs/queue entries or 60 album tiles) to bound DOM work.

Under **Saved playlists**, save the queue as a new playlist, replace/append its contents, update a selected playlist, or delete that saved list. Playlists store ordered references and preserve repeated entries and missing-file references. WMP 12's **Create playlist** opens these controls; earlier interfaces retain their task strips, trees and menus.

**Playback options** offers shuffle without repeats within a cycle, Off / Embedded loop / Repeat track / All tracks, system media keys and a ten-band equalizer (±12 dB). Flat resets all bands; automatic preamp headroom reduces clipping when boosting. The shared pipeline applies EQ to native and PCM output. Historical visualizers keep the original PCM before volume/EQ; original custom effects analyze the processed Web Audio graph. Timing and track-boundary discontinuities remain synchronized.

Select **Playback options → Repeat → Embedded loop** to use validated WAV `smpl`, AIFF sustain markers, or FLAC/Vorbis/Opus `LOOPSTART` with `LOOPEND`/`LOOPLENGTH` comments. The introduction plays once, then the region repeats until stopped or disabled. The option is disabled for files without valid markers, with a reason shown in the panel. Your mode preference persists; marker positions are read separately for each track. **Repeat track** still repeats the whole recording. Seeking before the region replays the introduction; seeking at/past its end returns to its start. Switching to Off continues from the current position through the remaining audio.

PCM embedded loops use bounded streaming and the common worklet; regions up to two seconds have a small decoded cache. Native loops use media-element seeking and may have audible gaps or timing drift; regions below 100 ms switch to the supplied WASM fallback. No sample-accurate, universally gapless or click-free looping is promised. See [loop formats and limits](docs/SUPPORTED-FORMATS.md#embedded-loop-metadata) and [playback architecture](docs/AUDIO-ARCHITECTURE.md#embedded-loop-points).

PCM playback prebuffers one successor in a second bounded eight-second ring. If ready, the worklet switches to it inside the current render block without adding silence; queue edits/seeks cancel or acknowledge pending handoffs. This also supports repeat-one/all. Native playback preloads the next file into a bounded cache but still uses Chromium's normal track transition: universal gapless playback and removal of codec padding are not claimed. No crossfade changes the recordings.

Media Session exposes metadata, position and playback/seek actions to OS controls. Optional native media-key bindings cover PCM playback too; they are released when no track is loaded or when disabled. Other apps may own a key, and macOS can require Accessibility permission. The playback panel reports unavailable bindings. Physical media-key routing, Windows behavior and listening tests remain manual checks.

Catalog data lives under Electron's user-data directory in `music-library/`: `library-v1.json`, a revisioned metadata journal and bounded artwork files. A single application instance owns each profile. Writes use atomic catalog replacement and serialized journal updates. The original files are read on demand; only a few playback files and visible artwork are cached. Back up this directory along with your music if you need to preserve playlists. Corrupt databases are reported and preserved, rather than silently reset. Refresh/rescan are explicit; there is no background filesystem watcher or automatic moved-file relinking.

## Checks and packaging

```sh
npm test
npm run lint
npm run package
npm run make
```

`package` creates a local application bundle under `out/`. `make` creates platform installers with the configured Forge makers and requires that platform's packaging tools. Packages are unsigned; Windows execution/installer behavior needs testing on Windows.

For each legacy integration suite, use a **fresh dedicated profile**. Persistent libraries mean different suites should not share a populated test profile:

```sh
npm start -- -- --remote-debugging-port=9223 --user-data-dir=/private/tmp/wmp-regression-profile
# In another terminal:
node scripts/interfaces-smoke.cjs
node scripts/generations-smoke.cjs
node scripts/generation-presets-smoke.cjs
node scripts/player-menus-smoke.cjs
node scripts/menu-interaction-smoke.cjs
node scripts/about-smoke.cjs
```

The check uses `test_music/Electrodrome.wav`. This local WAV also contains a valid embedded loop. That folder is a local, ignored fixture and is not included in the app. Set `WMP_TEST_MUSIC` to another local WAV path if needed, and `WMP_TEST_PORT` to change the debugging port. Use an isolated `--user-data-dir` for integration tests. The check reloads the dedicated player, populates its queue, checks playing/paused switching and shared state, exercises interface controls, and saves screenshots in a temporary directory. It restores saved preferences afterward. It can change the dedicated profile's persistent library, queue and playlists; never run it against your personal library profile.

To check embedded loops with a dedicated test profile, generate local fixtures with `node scripts/loop-fixtures.mjs`, then run `node scripts/loops-smoke.cjs` and `node scripts/loops-policy-smoke.cjs`. `node scripts/loops-local-smoke.cjs` also tests Electrodrome's original markers through a full region on native and WASM routes, all six interfaces, persistence and cleanup. These suites alter only the dedicated profile and write reports/screenshots under `/private/tmp/wmp-loop-fixtures`.

## Architecture

- `src/main.js` and `src/preload.js`: native file picker and narrow, validated file-loading IPC; context isolation, sandboxing and disabled renderer Node integration.
- `src/audio/`: one playback facade, equalizer and Web Audio graph; Chromium decoding with a streaming FFmpeg WASM fallback, bounded PCM worklet, and separate FFprobe metadata worker.
- `src/library/`: asynchronous persistent catalog/scanning, worker metadata client, queue policy, shared library management, album browser and filtering/grouping.
- `src/interfaces/`: generation-specific presentation templates/configuration and a controller that moves the existing shared components without recreating playback or the canvas.
- `src/themes/`: distinct styling for all six supported WMP generations.
- `src/visualizations/`: registry, shared analysis, effects, settings and full-screen controls.
- `src/renderer.js`: shared UI state and command handlers used by all presentations.

No new frameworks or dependencies were added for historical interfaces. Detailed milestone plans, reference notes and verification records are kept in the local `plans/` directory.

## MIDI and SoundFonts

Open or drop a Standard MIDI File (`.mid` or `.midi`) like other local music. A
same-folder SoundFont with the same basename takes precedence. For example,
`Race.sseq.mid` uses `Race.sseq.sf2`. Choose **File → Choose Default MIDI
SoundFont…** for MIDI tracks without a matching bank. The default persists
across launches. Provide your own SF2 files. The player reports an error if the
selected bank cannot be loaded.

MIDI uses the shared queue, transport, EQ and visualizations. Melodic-only
SF2 banks can resolve Channel 10 programs as melodic presets when the synth
would otherwise select a virtual GS drum kit.

Choose **Embedded loop** in the Repeat menu to use explicit MIDI loop markers
(paired EMIDI controller events or text markers). The intro plays once and
playback repeats from the start marker to the exclusive end marker. Gapless
handoffs between tracks are unavailable for MIDI.
See the [dependency notices](vendor/spessasynth-licenses/NOTICE.md).

## Expanded audio decoding

Chromium remains the first choice for reliable native formats. The supplied audio-only FFmpeg 5.1.4 WASM core handles fallback decoding in a worker, with continuous PCM sent to an eight-second shared ring and a common AudioWorklet. No whole-track temporary WAV is created and no native decoder executable is required. The core's JS/WASM pair is unchanged. All six interfaces use the same controls, analysis and playback state.

See [audio architecture](docs/AUDIO-ARCHITECTURE.md), the [format matrix](docs/SUPPORTED-FORMATS.md), and [core provenance/licensing](vendor/ffmpeg/AUDIT.md). `npm run package` includes local decoder assets and license notices. Development and production use cross-origin isolation for the bounded shared buffer; packaged playback is served from the confined `wmp://app/` origin. Preferences from an older `file://` package are not migrated to this new origin; reselect them once after upgrading. Development preferences retain their existing origin.

Dedicated integration session commands (these replace its session playlist):

```sh
npm start -- -- --remote-debugging-port=9223 --user-data-dir=/private/tmp/wmp-regression-profile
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
- Media Guide, radio, CD/device copying, premium services and skins are visible but disabled in the new task strips. No remote services are simulated.
- The persistent library is separate from the queue and saved playlists. Metadata is indexed separately with FFprobe, including technical fields, genre/tags and bounded JPEG/PNG artwork. Missing tags fall back to filenames.
- Playback files are loaded on demand into a small blob cache; each file is limited to 200 MB. See the [supported-format matrix](docs/SUPPORTED-FORMATS.md) for verified codecs and unsupported variants.
- Historical proprietary skin imports and remote streaming remain unsupported. Milestone 11 requires separate direction.
- macOS arm64 is the locally verified platform. Windows testing, native file-picker interaction and human listening checks remain manual verification items.

See [LICENSE](LICENSE) for the project's MIT license. The bundled FFmpeg core and its libraries retain their own [notices and license obligations](vendor/ffmpeg/AUDIT.md).

Milestone 10 integration uses generated temporary fixtures and an isolated profile:

```sh
node scripts/library-fixtures.mjs /private/tmp/wmp-m10-check
npm start -- -- --remote-debugging-port=9225 --user-data-dir=/private/tmp/wmp-m10-check/profile
# In another terminal, one at a time:
WMP_TEST_PORT=9225 node scripts/library-smoke.cjs /private/tmp/wmp-m10-check
WMP_TEST_PORT=9225 node scripts/library-scale-smoke.cjs /private/tmp/wmp-m10-check
```

Fixture generation uses the unchanged supplied WASM core only for test audio, plus copies of the ignored local `test_music/` files (including the supplied ALAC/AAC artwork examples). No generated audio or test profile is bundled. The scale check adds 1,000 tiny WAV files, measures renderer heartbeat gaps during scanning/indexing, checks pagination and tests cancel/resume. Temporary reports/screenshots stay in the fixture directory. The native folder/file pickers and actual hardware media keys need manual platform verification.
