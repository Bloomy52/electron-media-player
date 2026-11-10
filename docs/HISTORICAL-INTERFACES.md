# Historical player presentations

The supported selector entries are WMP **7/7.1**, **8**, **9 Series**, **10**, **11** and **12 (Windows 7)**. They share one
AudioEngine, persistent library/queue/playlists, PCM pipeline and pinned visualization integration. Interface
components move the existing controls/canvases rather than constructing another player. WMP 12 uses the same host window for distinct Library and Now Playing modes.

| Generation | Presentation and navigation                                                                                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7/7.1      | Sculpted silver housing, vertical task strip, split console and category-based library                                                                                            |
| 8          | Original XP-inspired layout, left task navigation and separate library/queue                                                                                                      |
| 9          | Compact task strip, Quick Access selector, inline transport and searchable grouped library                                                                                        |
| 10         | Metallic-blue top task tabs, Quick Access track selector, tree/detail library, list/media-information panel and horizontal playback deck                                          |
| 11         | Glossy dark task tabs, tab menus, back/forward view history, breadcrumb/search, Music navigation, album tiles/details, current-art thumbnail and centered glass playback controls |
| 12         | Light Library commands, multi-media tree, Play list, album browser; separate simplified Now Playing with mode-return controls                                                     |

## Using WMP 10, 11 and 12

Choose **Player version** while music plays or is paused. Audio source, playback position, gain/mute and
playlist stay intact. Unrestricted visualizations retain the same live engine. Period mode retains the
family/preset name when available, selecting its matching historical implementation; an unavailable family
falls back to period Bars and Waves. Resize and version changes do not reload the track.

The **Now Playing** and **Library** task tabs work; their arrows expose relevant menus. **Menus** or
**Ctrl+M** toggles classic File/View/Play/Tools menus. List-pane controls hide/show the shared Now Playing
list. WMP 10's Quick Access selector selects a track. WMP 11's back/forward buttons navigate view/category/
album history instead of offering Quick Access.

Only one classic/task/Organize menu opens at a time; selecting another heading or a direct bar command dismisses its peers. Outside clicks dismiss menus, and Escape returns focus to the opening heading. Popups use each generation’s existing palette, border, font and selection treatment.

WMP 10 browses All Music, Album Artist and Album with shared detail rows and live search. WMP 11 adds
album tiles using embedded JPEG/PNG covers, per-album tracks, Artists and Songs views. Click a tile to
browse it; double-click or Enter selects or adds that track in the shared queue and plays it. **Play first track**
selects that album's first displayed track; it does not create a separate album queue. The persistent collection and Now Playing queue are separate. Missing artwork uses an original music-note placeholder.
No cover art or media information is downloaded.

In WMP 11, the Now Playing tab menu offers **Album Art**, a static display of the current track's cover,
and **Show Visualization**. Artwork display suspends visualization rendering/PCM analysis while audio
continues. Selecting a visualization—even the already selected preset—returns to audio-reactive rendering.
Track artwork also appears in the library and playback deck. Album Art is not advertised as a visualization
family. Fullscreen uses the same stage and retains its working exit/menu/settings controls.

Selected generation, per-generation library grouping, the artwork preference and list-pane preference
persist with existing visualization/volume settings. Search, album-detail selection, navigation history,
and classic-menu visibility are session state; the indexed collection, monitored folders, queue, saved playlists and playback options persist. History starts afresh on a generation
change. Queue removal/clearing preserves library records; bounded file/artwork caches own blob-URL cleanup.

## Visualization compatibility

The owner's `plans/VISUALIZATION_VERSIONS.md` determines bundled families; the pinned upstream catalog
selects implementations. WMP 10 bundles Alchemy, Ambience, Bars and Waves, Battery, Particle, Plenoptic
and Spikes. WMP 11 bundles only Alchemy, Bars and Waves and Battery. Musical Colors is not a default in
either. Optional packs and third-party effects remain separately labeled in extended/unrestricted catalogs.

WMP 10 uses Alchemy preset 2, its older Bars/Scope variants and appropriate Battery variants; WMP 11
uses Alchemy preset 3, the shared unversioned Bars/Waves implementation and WMP 11 Battery variants.
The upstream verification record documents WMP 11 Bars drawing the same output as the current version.
WMP 10's Spikes color is the upstream documented player color. The historical analyzer uses `wmp9`
arithmetic for 9/10 and `wmp11` arithmetic for 11. No upstream algorithms, source assets or WASM core
were modified. See [visualization architecture](VISUALIZATIONS.md) for timing, rendering and licensing.

## References and approximations

Microsoft's [WMP 10 release announcement](https://news.microsoft.com/source/2004/09/02/final-availability-of-windows-media-player-10-brings-more-music-and-more-choices-to-music-fans/)
and [WMP 11 release announcement](https://news.microsoft.com/source/2006/10/30/microsoft-releases-windows-media-player-11-for-windows-xp/)
provide the period context and the latter's emphasis on artwork and search. WMP 10's task arrangement was
checked against the [Advent/Medion guide](https://cdn.medion.com/downloads/anleitungen/bdapcadv20027907uk.pdf),
printed page 34. WMP 11's layout/navigation were checked against the annotated figures on printed pages
263–267 of [Pearson's Vista chapter](https://ptgmedia.pearsoncmg.com/images/9780789734723/samplechapter/0789734729_Chapter_08.pdf).
The downloaded reference pages were inspected locally and are not included in the application/repository.

These are original HTML/CSS full-mode interpretations. Metallic/gloss colors, geometry, fonts and symbols
approximate historical chrome; native OS window controls remain. WMP 11 uses a light library inside dark
chrome and a tabbed Now Playing view, not WMP 12's separate compact window. Rip, Burn, Sync, Guide,
Online Stores, Year browsing and unsupported device/service functions are not implemented. Genre organization, shuffle/repeat, saved playlists and EQ are available through shared library/playback tools. Unavailable task/category controls are disabled; no proprietary skins, DLLs or logo assets
are distributed. Metadata editing and automatic folder watching are absent; Refresh/Rescan explicitly update the persistent library.

## Verification

```sh
npm test
npm run lint
npm run package
# Run a dedicated player with --remote-debugging-port=9223, then one check at a time:
node scripts/generations-smoke.cjs
node scripts/generation-presets-smoke.cjs
node scripts/interfaces-smoke.cjs
node scripts/formats-smoke.cjs
```

These tests replace the dedicated session's playlist and restore saved preferences. They use ignored
`test_music/` fixtures and write screenshots/reports to temporary directories. The generation suite checks
native WAV and WASM WMA across all six interfaces during playback/pause, menus, search, album browsing,
artwork, preset mapping, persistence, 760×560 layout and fullscreen. The preset suite exercises every WMP
10/11 built-in preset with both native and WASM PCM. Deterministic tests cover grouping/index integrity and
catalog variants. Detailed milestone evidence is kept locally in `plans/MILESTONE-7.md`.

Milestone 7 on macOS arm64: 27 automated tests, lint and packaging passed. The packaged generation and
interface suites passed; all 174 WMP 10/11 preset/backend combinations produced real audio-reactive output.

macOS arm64 is the locally verified platform. Windows, physical listening, native file-picker interaction,
actual OS minimize/restore and hours-long runs remain manual verification. Upstream historical exactness
claims are not independently recertified by these host integration tests.

## WMP 12 (Windows 7)

The light-blue Library replaces WMP 11 task tabs with Organize/Stream/Create playlist commands and a
Play/Burn/Sync list header. It keeps navigation history, a media tree, album tiles/details, search, artwork
and shared playback controls. Only local music is active; unavailable services and other media types are disabled.
The lower-right **Switch to Now Playing** button opens a simplified dark surface without library chrome;
the upper-right **Switch to Library** button returns. **Now Playing options** or right-click on the stage
opens artwork/visualization/settings commands. Ctrl+M toggles classic menus in Library. Visualization
settings show the shared selector toolbar when opened; otherwise WMP 12 keeps it collapsed.

The separation and mode-button positions follow the help reproduced in
[DiscoverSkills' WMP 12 guide](https://manuals.plus/m/2126e96225b1c253b2f1299d85d8ede38a24281dc52defdc02d9073d0271d023).
The Organize/Stream controls are also documented in the
[Philips manual, printed page 21](https://www.documents.philips.com/assets/20231127/124583ab4f42402ab015b0c7007951f9.pdf).
This is an original interpretation in the same application window, preserving its 760×560 minimum.
It does not reproduce native Aero transparency or independently resize a compact OS window.
WMP 12 uses Alchemy, Bars and Waves and Battery with upstream WMP 12 presets/analyzer. Album Art stays
a static display mode and suspends PCM/render work. Optional packs retain compatibility/distribution labels.

## Milestone 8 verification

On macOS arm64, 28 automated tests, lint and packaging passed. Development and packaged checks cover
all 36 directed generation transitions with both native WAV and FFmpeg WMA, paused switching,
shared context/playlist/volume/position, library access, real visualization signal, fullscreen, resize and
persisted WMP 12 selection. WMP 12 artwork suspension, menus and settings also passed.
The packaged preset sweep passed 236 WMP 10/11/12 preset/backend combinations, including all 31 WMP 12
built-ins with both native and FFmpeg audio. Six supplied native/FFmpeg format fixtures passed seeking, pause/resume, shared analysis and bounded-buffer checks.
All six layouts were inspected at 760×560. Windows, physical listening and native OS interactions remain
manual checks. Local milestone research and reports are recorded in `plans/MILESTONE-8.md`.

## Current library/playback integration

All six generations expose folder scanning, refresh/rescan/cancellation, persistent metadata/artwork, artist/album/genre organization, search/sorting and missing/duplicate/error filters in Media Library. Library rows add/select tracks in the separate persistent queue; large lists are paged. Saved playlist controls create, load/append, update and delete ordered references without changing source files. WMP 12 Create playlist opens those controls. WMP 7/9/10/11 retain their distinct task strips, menus and library structures; the populated WMP 8 library hides its initial help card so rows remain visible at minimum size.

Generation-styled Playback options and Tools menu entries expose shuffle, repeat-one/all, media keys and EQ. Shared PCM prebuffering supports conditional gapless handoffs without replacing visualization or audio engines; native boundaries remain Chromium-dependent. Refer to the README for usage and current platform limitations. Milestone 9 skins/Studio are excluded from this branch.
