# Bundled FFmpeg WebAssembly core

This software uses code of [FFmpeg](https://ffmpeg.org), Copyright (c) 2000-2026
the FFmpeg developers, licensed under the GNU Lesser General Public License,
version 2.1 or later. The license text is in licenses/LGPL-2.1.txt. Electron Media
Player is not affiliated with or endorsed by the FFmpeg project.

Electron Media Player uses a custom multithread audio-only FFmpeg 7.1.6 core,
compiled with Emscripten 3.1.61. The generated core reports LGPL 2.1 or later.
GPL and nonfree components are disabled. Linked external audio libraries are
LAME, Ogg, Vorbis, Opus, and zlib; their respective license terms also apply.
The FFmpeg command-line sources are modified for WebAssembly; the changes are
in fftools-n7.1.patch, and AUDIO-BUILD.md describes the full build.

- Complete source for this core, including its libraries, patches and build files: https://github.com/Bloomy52/electron-media-player/releases/tag/ffmpeg-core-7.1.6
- FFmpeg source: https://github.com/FFmpeg/FFmpeg/tree/n7.1.6
- WASM bindings source: https://github.com/ffmpegwasm/ffmpeg.wasm/tree/f876f907c7e9b9bf51d4ed0b913a855a63ae63fc
- FFmpeg licensing: https://ffmpeg.org/legal.html

## Other components in the core

- LAME (LGPL), https://lame.sourceforge.io: licenses/LAME.txt
- libogg and libvorbis (BSD), Xiph.Org Foundation, https://xiph.org: licenses/Ogg.txt and licenses/Vorbis.txt
- Opus (BSD), https://opus-codec.org: licenses/Opus.txt
- zlib (zlib license), Jean-loup Gailly and Mark Adler, https://zlib.net: licenses/zlib.txt
- ffmpeg.wasm bindings (MIT), Copyright (c) 2019 Jerome Wu: licenses/ffmpeg.wasm.txt
