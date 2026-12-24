# Bundled FFmpeg WebAssembly core

Electron Media Player uses a custom multithread audio-only FFmpeg 7.1.6 core,
compiled with Emscripten 3.1.61. The generated core reports LGPL 2.1 or later.
GPL and nonfree components are disabled. Linked external audio libraries are
LAME, Ogg, Vorbis, Opus, and zlib; their respective license terms also apply.
The FFmpeg command-line sources are modified for WebAssembly; the changes are
in fftools-n7.1.patch, and AUDIO-BUILD.md describes the full build.

- FFmpeg source: https://github.com/FFmpeg/FFmpeg/tree/n7.1.6
- WASM bindings source: https://github.com/ffmpegwasm/ffmpeg.wasm/tree/f876f907c7e9b9bf51d4ed0b913a855a63ae63fc
- FFmpeg licensing: https://ffmpeg.org/legal.html
