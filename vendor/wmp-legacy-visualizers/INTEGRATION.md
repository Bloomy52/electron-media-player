# Pinned standalone engine

Source: https://github.com/ryancircelli/wmp-legacy-visualizers
Revision: cc79d5f28640d6c00926e9a90c039f645f59b03f (master inspected 2026-11-08).

Only the standalone visualizers package and root MIT LICENSE are vendored. No upstream player UI,
Spotify code, proprietary DLLs or extracted assets are included. Upstream files are unchanged.
The host compiles TypeScript through the pinned TypeScript 5.9.3 build-time transformer in Webpack; no runtime dependencies.
Embedded WASM kernels are the upstream committed artifacts; assembly sources/build tools remain available.

MIT applies except src/goom/, LGPL-2.1-only (see its LICENSE). Full standalone source, assembly, tools,
license texts and this notice accompany packaged apps under Resources/wmp-legacy-visualizers.
Goom remains replaceable by rebuilding the application with modified source; no technical restrictions on
modifying/relinking it are introduced. Retain these notices and provide corresponding source/build materials
when redistributing. The host application uses Electron Forge/Webpack (root package-lock.json).

Upstream states its images/tables are independently generated recreations. Fidelity claims are upstream's
measurements, not independent certification here. MIT does not grant rights to Microsoft designs or
third-party artwork/trademarks. The host labels downloadable/third-party families separately from defaults.
