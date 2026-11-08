# Historical player presentations

The supported selector entries are WMP **7/7.1**, **8**, **9 Series**, **10** and **11**. They share one
AudioEngine, session collection/playlist, PCM pipeline and pinned visualization integration. Interface
components move the existing controls/canvases rather than constructing another player. WMP 12 is absent.

| Generation | Presentation and navigation                                                                                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7/7.1      | Sculpted silver housing, vertical task strip, split console and category-based library                                                                                            |
| 8          | Original XP-inspired layout, left task navigation and shared session list                                                                                                         |
| 9          | Compact task strip, Quick Access selector, inline transport and searchable grouped library                                                                                        |
| 10         | Metallic-blue top task tabs, Quick Access track selector, tree/detail library, list/media-information panel and horizontal playback deck                                          |
| 11         | Glossy dark task tabs, tab menus, back/forward view history, breadcrumb/search, Music navigation, album tiles/details, current-art thumbnail and centered glass playback controls |

## Using WMP 10 and 11

Choose **Player version** while music plays or is paused. Audio source, playback position, gain/mute and
playlist stay intact. Unrestricted visualizations retain the same live engine. Period mode retains the
family/preset name when available, selecting its matching historical implementation; an unavailable family
falls back to period Bars and Waves. Resize and version changes do not reload the track.

The **Now Playing** and **Library** task tabs work; their arrows expose relevant menus. **Menus** or
**Ctrl+M** toggles classic File/View/Play/Tools menus. List-pane controls hide/show the shared Now Playing
list. WMP 10's Quick Access selector selects a track. WMP 11's back/forward buttons navigate view/category/
album history instead of offering Quick Access.

WMP 10 browses All Music, Album Artist and Album with shared detail rows and live search. WMP 11 adds
album tiles using embedded JPEG/PNG covers, per-album tracks, Artists and Songs views. Click a tile to
browse it; double-click or Enter on a track plays it using its original playlist index. **Play first track**
selects that album's first displayed track; it does not create a separate album queue. The collection and
Now Playing list remain the same session list. Missing artwork uses an original music-note placeholder.
No cover art or media information is downloaded.

In WMP 11, the Now Playing tab menu offers **Album Art**, a static display of the current track's cover,
and **Show Visualization**. Artwork display suspends visualization rendering/PCM analysis while audio
continues. Selecting a visualization—even the already selected preset—returns to audio-reactive rendering.
Track artwork also appears in the library and playback deck. Album Art is not advertised as a visualization
family. Fullscreen uses the same stage and retains its working exit/menu/settings controls.

Selected generation, per-generation library grouping, the artwork preference and list-pane preference
persist with existing visualization/volume settings. Search, album-detail selection, navigation history,
classic-menu visibility and the imported collection are session state. History starts afresh on a generation
change. Removing/clearing tracks retains the existing blob-URL cleanup ownership.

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
Online Stores, Genre/Year browsing, shuffle/repeat and unsupported device/service functions are not
implemented. Unavailable task/category controls are disabled; no proprietary skins, DLLs or logo assets
are distributed. Playlist/library persistence, metadata editing and automatic folder watching are absent.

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
native WAV and WASM WMA across all five interfaces during playback/pause, menus, search, album browsing,
artwork, preset mapping, persistence, 760×560 layout and fullscreen. The preset suite exercises every WMP
10/11 built-in preset with both native and WASM PCM. Deterministic tests cover grouping/index integrity and
catalog variants. Detailed milestone evidence is kept locally in `plans/MILESTONE-7.md`.

Milestone 7 on macOS arm64: 27 automated tests, lint and packaging passed. The packaged generation and
interface suites passed; all 174 WMP 10/11 preset/backend combinations produced real audio-reactive output.

macOS arm64 is the locally verified platform. Windows, physical listening, native file-picker interaction,
actual OS minimize/restore and hours-long runs remain manual verification. Upstream historical exactness
claims are not independently recertified by these host integration tests.
