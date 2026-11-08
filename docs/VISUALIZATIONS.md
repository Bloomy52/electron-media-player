# Historical visualizations

The player uses the standalone [WMP Legacy Visualizers](https://github.com/ryancircelli/wmp-legacy-visualizers)
engine, pinned to **cc79d5f28640d6c00926e9a90c039f645f59b03f**. Its source, embedded WASM kernels,
assembly sources, tests and documentation are retained in `vendor/wmp-legacy-visualizers`.
No upstream application UI is imported. Application code remains JavaScript; TypeScript 5.9.3 is a pinned
build-only dependency for upstream sources. `npm ci`, `npm test`, `npm run lint` and `npm run package`
use the normal project workflow. Core rendering algorithms are unchanged.

## Version compatibility

The default **Period built-ins** catalog follows the owner-maintained `plans/VISUALIZATION_VERSIONS.md`:

| Family              |       WMP 7/7.1        | WMP 8 | WMP 9 |
| ------------------- | :--------------------: | :---: | :---: |
| Alchemy             |           —            |   —   |  Yes  |
| Ambience            |          Yes           |  Yes  |  Yes  |
| Bars and Waves      |          Yes           |  Yes  |  Yes  |
| Battery             |           —            |  Yes  |  Yes  |
| Musical Colors      | Distribution-dependent |  Yes  |   —   |
| Particle / Dotplane |          Yes           |  Yes  |  Yes  |
| Plenoptic           |          Yes           |  Yes  |  Yes  |
| Spikes              |          Yes           |  Yes  |  Yes  |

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
This mode intentionally ignores player-era filtering; it does not add WMP 10–12 interfaces.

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
the fixed-step spectrum layout, matching the upstream host capability selection. WMP 7/8 use the upstream `wmp7` arithmetic; WMP 9 uses `wmp9`. Unrestricted
version variants select their corresponding upstream analyzer build. No extra AudioContext or competing
playback path is created. The generic analyser remains for existing custom effects and diagnostics.

PCM is captured before output volume/mute, so visualization sensitivity is independent of listening volume.
Sensitivity defaults to 1; increasing it explicitly changes analyzer input gain. Historical palettes are kept
intact (palette controls apply only to custom effects). Seeking, source discontinuities, pauses and visibility
changes reset analyzer history rather than combining unrelated samples. Silence uses upstream digital-silence
values. Pausing renders the historical paused state once and suspends animation; resume continues playback.
The current transferred-block tap may drop visualization samples under main-thread load; its bounded
backpressure/discontinuity reporting prevents stale analysis or unbounded messages, without affecting audio.

One requestAnimationFrame loop is capped at 30 fps; the host never changes original algorithm quirks
(`intended: false`). **Original dimensions** is the default, using upstream native surfaces/stretch rules.
**Fit (bounded)** and **Half resolution** call upstream scale APIs; fixed-size families intentionally retain
their native dimensions. WebGL2 presentation is automatic on a supported hardware GPU; upstream selects
Canvas 2D when unavailable or software-rendered. Settings can explicitly select Canvas 2D. These are output
backends for the same historical algorithms, including CPU/software rasterization for 3D families.

The legacy canvas/presenter is reused across families. Replaced raw engines are released for garbage
collection. Backend replacement and destruction release the GL context/canvas; destruction also cancels the
frame, disconnects observers, unsubscribes PCM and removes listeners. Original custom effects retain their
own 2D canvas/lifecycle and are destroyed when leaving them. Resize/fullscreen and interface switching
operate on these shared canvases without reloading audio. Catalog, selected preset/settings, renderer and
scale persist with the existing player preferences.

## Verification and limits

Run a dedicated player with `npm start -- -- --remote-debugging-port=9223`, then run checks one at a time:

```sh
node scripts/legacy-visualizations-smoke.cjs
node scripts/formats-smoke.cjs
node scripts/interfaces-smoke.cjs
node scripts/visualization-performance.cjs
```

These replace that session's playlist and restore its saved preferences. The legacy suite uses the local
ignored `test_music/Electrodrome.wav` and `title.wma`, checks version filtering, initial families/presets,
actual PCM spectrum, both backends, scaling, fullscreen, pause/resume, optional engines, persistence and
cleanup. It writes screenshots and a performance report to a temporary directory. Automated unit tests
compare real upstream rendering on PCM versus silence for the six initial families and verify analyzer bytes
and historical selection. Detailed local results are recorded in `plans/MILESTONE-5.md`.

Locally verified on macOS arm64: 23 automated tests, lint and packaging passed. Development and packaged
integration runs exercised 76 period presets plus the first preset in all 47 upstream families and six custom
effects, native WAV and WASM WMA, both backends, fullscreen, resize, persistence and cleanup. All supplied
format fixtures passed the shared playback/analysis checks, and the three-interface regression check passed.
A five-second packaged WMP 9 Battery Randomization measurement advanced audio by 5.003 seconds, with
steady render median 5.05 ms / p95 6.29 ms after the first ten renders. Rapid Battery preset initialization
reached 329 ms in the wider sweep; transitions can briefly stall the UI while audio continues independently.
These measurements describe this machine and tested presets, not a universal frame-rate guarantee.

Windows, prolonged sessions and human perceptual comparison with original WMP installations remain manual.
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
