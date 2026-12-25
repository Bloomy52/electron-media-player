# Historical visualizations

The player uses the standalone [WMP Legacy Visualizers](https://github.com/ryancircelli/wmp-legacy-visualizers)
engine, pinned to **cc79d5f28640d6c00926e9a90c039f645f59b03f**. Its source, embedded WASM kernels,
assembly sources, tests and documentation are retained in `vendor/wmp-legacy-visualizers`.
No upstream application UI is imported. Application code remains JavaScript; TypeScript 5.9.3 is a pinned
build-only dependency for upstream sources. `npm ci`, `npm test`, `npm run lint` and `npm run package`
use the normal project workflow. Core rendering algorithms are unchanged.

## Version compatibility

The following table shows which visualization families are available in each historical WMP version.

| Family              |       WMP 7/7.1        | WMP 8 | WMP 9 | WMP 10 | WMP 11 | WMP 12 |
| ------------------- | :--------------------: | :---: | :---: | :----: | :----: | :----: |
| Alchemy             |           —            |   —   |  Yes  |  Yes   |  Yes   |  Yes   |
| Ambience            |          Yes           |  Yes  |  Yes  |  Yes   |   —    |   —    |
| Bars and Waves      |          Yes           |  Yes  |  Yes  |  Yes   |  Yes   |  Yes   |
| Battery             |           —            |  Yes  |  Yes  |  Yes   |  Yes   |  Yes   |
| Musical Colors      | Distribution-dependent |  Yes  |   —   |   —    |   —    |   —    |
| Particle / Dotplane |          Yes           |  Yes  |  Yes  |  Yes   |   —    |   —    |
| Plenoptic           |          Yes           |  Yes  |  Yes  |  Yes   |   —    |   —    |
| Spikes              |          Yes           |  Yes  |  Yes  |  Yes   |   —    |   —    |

Families contain the upstream historical implementations, not the previous approximations. Preset names
and ordering follow the upstream flat list/base menu order. Versioned overrides are selected by normalized
name; unchanged base presets remain available even where the catalog labels only their latest implementation.
Examples: WMP 9's Alchemy is preset 1, not the unversioned WMP 12 variant; WMP 7/8 Bars differ from WMP 9;
Battery's 26 effects use their matching build variants; WMP 7 Musical Colors ends in WinMe 3D instead of
Ice Crystals, and its Ambience omits Thingus. WMP 7 and 7.1 share the upstream matching ports.

**Period + optional packs** adds compatible upstream catalog families, visibly labeled Optional pack or
Third-party add-on. Catalog ranges for optional packs describe upstream compatibility, not proof that a pack
shipped with that player or was available on its release date. They are not labeled Microsoft defaults.
**All visualizations** includes every upstream family/version variant and the original custom effects.
This mode intentionally ignores player-era filtering; all six supported player interfaces retain their own presentation.

Additional upstream families include Blazing Colors, Color Cubes, Pulsing Colors, Trilogy I–III, Dungeon
Siege, SnowTime, StarTime, Eclectic Colors, 3D Alchemy, Picture Viz I/II/3D, Kid Drawing, Shacojin, Yule Log,
Goom, Plus! 3-D, Windows Media 9 Series, Googly Moogly!, Phthalo's Corona, Ripple, Better Bars, Clarify,
PixelTrip, Animator, Flashes, Celestial, Fire Dancer, Bubbles, Ribbons, Gigertron 3D, Analyzed, Grind, T3,
TwistedPixel, Energy Bliss and 3D Spectrum Analyzer. The catalog preserves upstream names, including
its original custom TwistedPixel scripts. Some artwork is an upstream recreation; see its README's fidelity
and source-material notes. Historical DLL comparison claims are upstream's, not independently certified here.

## Audio and lifecycle

`src/visualizations/legacy-engine.js` hosts upstream `createEngine`, `PRESETS`, `CATALOG`, `makeLevel`
and `createPcmSource`. The existing playback worklet's bounded PCM subscription supplies interleaved stereo
float32 at the actual device sample rate for both native Chromium and WASM playback. Upstream converts
these samples to its historical 16-bit analyzer input, hop-aligned at 30 snapshots per second, producing
1024 frequency/waveform bytes per channel and WMP timestamps. Musical Colors requests
the fixed-step spectrum layout, matching the upstream host capability selection. WMP 7/8 use the upstream `wmp7` arithmetic; WMP 9/10 use `wmp9`; WMP 11 uses `wmp11`; WMP 12 uses `wmp12`. Unrestricted
version variants select their corresponding upstream analyzer build. No extra AudioContext or competing
playback path is created. The generic analyzer remains for existing custom effects and diagnostics.

PCM is captured before output volume/mute and the shared equalizer, so visualization sensitivity is independent of listening volume.
Sensitivity defaults to 1; increasing it explicitly changes analyzer input gain. Historical palettes are kept
intact (palette controls apply only to custom effects). PCM gapless handoffs reset the track clock and mark discontinuities without replacing the visualization engine. Seeking, source discontinuities, pauses and visibility
changes reset analyzer history rather than combining unrelated samples. Silence uses upstream digital-silence
values. Pausing holds the picture after one paused render, except Particle continues its historical idle spin when WMP pacing is selected. Fixed frame limits suspend all paused animation. Resume continues playback.
The current transferred-block tap may drop visualization samples under main-thread load; its bounded
backpressure/discontinuity reporting prevents stale analysis or unbounded messages, without affecting audio.

## Selection, fullscreen and presentation

The **Visualizations** button and right-click menu provide an original WMP-inspired two-column family /
preset flyout. Preset names/order come from the upstream catalog, with a check beside the current choice.
Families are grouped as built-in, bundled in other WMP generations, optional packs, third-party add-ons or original custom effects. In All versions, a later built-in is never relabeled as a separately distributed pack; upstream implementation-group tooltips distinguish variant provenance without renaming presets. The menu
shows the selected WMP generation (or All versions); Musical Colors' WMP 7 distribution caveat remains in
the family tooltip/settings. Optional means separately distributed, not bundled with that player.
Toolbar arrows and fullscreen controls navigate families and presets independently, wrapping in catalog order.
The chosen preset for each family is remembered. Menus support arrow keys, Home/End, Enter, Escape and Tab.

| Shortcut                     | Action                                                                |
| ---------------------------- | --------------------------------------------------------------------- |
| Alt+Left / Alt+Right         | Previous / next family                                                |
| Alt+Up / Alt+Down            | Previous / next preset                                                |
| F11                          | Enter / leave visualization fullscreen (Mac keyboards may require Fn) |
| Escape                       | Close the visualization menu, or leave fullscreen                     |
| Shift+F10 / context-menu key | Open the menu while the visualization has focus                       |

Arrow shortcuts leave text fields/selects alone and apply in Now Playing. F11 from the library first opens
Now Playing. Fullscreen includes the same menu, navigation and settings controls without duplicating state.
Idle controls/cursor hide after 2.5 seconds and return on real pointer motion or keyboard/focus input;
focused controls and open menus/settings remain accessible. Exit restores focus. Stationary synthetic hover
events over a changing canvas do not reset the idle timer. Fullscreen itself and menu-open state are transient.

Settings separates **Picture layout** from **Rendering scale**:

- **Stretch to window (historical)** retains the earlier GDI-style stretch and is the default.
- **Preserve aspect ratio** fits and centers the native surface's shape with letterboxing.
- **Native pixels (1:1)** centers the original surface with equal backing-store/CSS dimensions, without
  resampling through a window-size intermediary. Surfaces larger than the view are clipped; OS/Retina
  display scaling can still apply. Rendering-scale overrides are disabled in this mode.
- **Original dimensions**, **Fit (bounded)** and **Half resolution** use upstream scale APIs; fixed-size
  families retain upstream native-size rules. Resolution/layout/backend choices apply to historical ports;
  custom effects have no historical native surface and retain their responsive Canvas layout.
- Musical Colors scales its 350x320 canvas at most 3x per axis and pads larger windows black from the
  top-left, so a full-screen window was only partly covered. Outside Native pixels the host renders it
  within 1050x960, keeping the view's shape, and stretches that over the view. This is a host-side
  approximation: the upstream algorithm is unchanged, and Native pixels still shows the padded 1:1 output.
- The Bars preset draws 50 bars of 5 pixels at any view size, so a large view left them in a small clump.
  Outside Native pixels the host renders it at a whole fraction of the view and enlarges that with sharp
  edges. The fraction keeps at least 330 pixels of width, or 660 before Half resolution halves it; a view
  narrower than that isn't enlarged. This too is a host-side approximation; Native pixels keeps the 1:1 bars.

WebGL2 presentation is automatic on a supported hardware GPU; upstream falls back to Canvas 2D when
unavailable or software-rendered. Settings can explicitly select Canvas 2D. These are output backends for
the same algorithms, including software rasterization for 3D families. The host retains `intended: false`;
no historical quirks or rendering algorithms have been repaired merely to improve performance.

## Pacing, visibility and resource management

**Historical WMP timer** is the default. The upstream host's documented WMP 7–12 pacing rule
([pinned ticker source](https://github.com/ryancircelli/wmp-legacy-visualizers/blob/cc79d5f28640d6c00926e9a90c039f645f59b03f/app/src/app/ticker.ts))
is reproduced in `presentation.cjs`, attributed under the bundled MIT license. For the first eight renders,
the timer delay is 30 ms. Thereafter it uses the last eight render/present costs and a delay of
`trunc(clamp(max(mean/0.6, 33.333) - mean, 10, 500))` milliseconds. Preset changes clear this history.
There is at most one Render per display frame, no catch-up after stalls, and 2 ms vsync slack. A timed wake
plus one animation callback replaces a continuously polling animation loop. Actual cadence depends on
render cost and display refresh rate. Optional 15/30/60 fps caps intentionally change animation timing;
custom effects use a 30 fps cap for the WMP selection because they have no historical host behavior.

The renderer explicitly suspends frames/timers and unsubscribes historical PCM when the visualization
view is hidden, the document is hidden, the native window is hidden/minimized, or playback is idle.
PCM analysis restarts on visibility/resume instead of processing invisible audio. Custom effects share the
visibility gate and do not sample their analyzer while suspended. Electron provides a narrowly scoped
visibility notification/query; context isolation, sandboxing and disabled renderer Node integration remain.
A revision guard prevents a delayed initial visibility query from overriding a more recent event.

The legacy canvas/presenter is reused across families; compatible interface switches retain the raw engine
when its preset implementation is unchanged. Replaced engines are released for garbage collection. Backend
replacement/destruction release the GL context/canvas. Destruction cancels both timer and animation frame,
disconnects observers and removes PCM/window/media/visibility listeners. Track clear/load boundaries reset
analysis and stale waiting state. Settings persist catalog, family/preset choices, per-effect configuration,
sensitivity, palette, backend, layout, resolution and pacing; resize/fullscreen never reload audio.

## Verification and limits

Run each check one at a time against a dedicated player with a fresh profile. Close the player between checks.
Use `npm start -- -- --remote-debugging-port=9223 --user-data-dir="$(mktemp -d)"` to launch each session.
[Windows instructions](TESTING.md#running-them)

```sh
node scripts/visualization-refinement-smoke.cjs
node scripts/legacy-visualizations-smoke.cjs
node scripts/formats-smoke.cjs
node scripts/interfaces-smoke.cjs
node scripts/visualization-performance.cjs
```

These replace that session's playlist and restore its saved preferences. The legacy suite uses a looping WAV and a WMA
from the ignored local `test_music/` folder (see [TESTING.md](TESTING.md)), checks version filtering, initial families/presets,
actual PCM spectrum, both backends, scaling, fullscreen, pause/resume, optional engines, persistence and
cleanup. It writes screenshots and a performance report to a temporary directory. Automated unit tests
compare real upstream rendering on PCM versus silence for the six initial families and verify analyzer bytes
and historical selection.

Milestone 6 verification on macOS arm64: 26 automated tests, lint and packaging passed. The refinement
suite covers actual menu/keyboard selection, 100 rapid preset changes, 18 rapid track switches, WMP 7/8/9,
native WAV/AAC and WASM WMA, fullscreen settings/idle controls, small-window bounds, native/aspect/scaled
layout, both backends, paused Particle behavior, hidden-view/visibility-handler suspension and complete
settings persistence/cleanup. A five-minute packaged WMA run passed with zero underruns, bounded buffers,
accurate timing, rapid seeking, completion and shutdown. It also exposed and verified a fix for a prefilled
PCM startup notification race that could otherwise trigger a false decoder-stall error after 15 seconds.

On this machine, three-second Bars/WAV CPU deltas were renderer 0.286 s / GPU 0.249 s while visible,
versus renderer 0.102 s / GPU 0.057 s in the library with no visualization frames/timer/PCM observer.
Historical cadence was about 30.48 fps; explicit limits measured about 15.24, 30 and 60 fps. These are
whole-player measurements, not universal performance guarantees. The five-minute run used 33.01 CPU
seconds in the renderer and 32.44 in the GPU process; decoder heaps stayed 32 MB each.

Milestone 5 verification on macOS arm64: 23 automated tests, lint and packaging passed. Development and packaged
integration runs exercised 76 period presets plus the first preset in all 47 upstream families and six custom
effects, native WAV and WASM WMA, both backends, fullscreen, resize, persistence and cleanup. All supplied
format fixtures passed the shared playback/analysis checks, and the three-interface regression check passed.
A five-second packaged WMP 9 Battery Randomization measurement advanced audio by 5.003 seconds, with
steady render median 5.05 ms / p95 6.29 ms after the first ten renders. Rapid Battery preset initialization
reached 329 ms in the wider sweep; transitions can briefly stall the UI while audio continues independently.
These measurements describe this machine and tested presets, not a universal frame-rate guarantee.

Windows, actual OS minimize/restore, hours-long sessions and human perceptual comparison with original WMP installations remain manual. Native automation permissions were unavailable; automated checks exercise the same window-visibility handler directly.
Some upstream downloadable effects are CPU-heavy; native dimensions and the frame cap bound their cost,
but every preset/hardware combination has not been benchmarked. Picture-based families use upstream default
artwork; selecting personal picture folders and supplying album artwork to these engines are not implemented.
The player offers the upstream compatible catalog, not installation of arbitrary proprietary plug-ins.

## Licenses and distribution

See [the upstream integration notice](../vendor/wmp-legacy-visualizers/INTEGRATION.md),
[MIT license](../vendor/wmp-legacy-visualizers/LICENSE) and
[Goom's LGPL-2.1 license](../vendor/wmp-legacy-visualizers/src/goom/LICENSE).
The complete standalone source/build materials and notices accompany packaged apps in
`Resources/wmp-legacy-visualizers`. Goom is rebuildable/relinkable from that source using the host project;
retain notices and corresponding source/build materials when distributing modifications. No proprietary
Microsoft binaries, skins or extracted artwork are distributed, and upstream licensing does not grant
rights to others' designs, artwork or trademarks. No upstream source modifications were made.
