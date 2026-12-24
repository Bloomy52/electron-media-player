# Supplied FFmpeg core audit

Copied unchanged from the `ffmpeg/` folder of the local AudioRoll-Web checkout on 2026-12-23 and inspected with `node scripts/audit-ffmpeg.mjs`, which also checks these hashes against `manifest.json`.

- `ffmpeg-core.js` SHA-256: `83969dbc781176d8b83199b71e0d350a3fb4dff671272df8962ae53a11460a17`
- `ffmpeg-core.wasm` SHA-256: `e96739b6e4fb7e744324073f46ceb62c020a93351e13c564afeae6090267c19d`
- `ffmpeg-core.node.mjs` SHA-256: `70c3756230ba386bdb9ac1d4cef3f133e4f78b39048df3e09a17afe69143bc5a` (supplied as `ffmpeg-core.node.js`; renamed so Node loads it as a module. Used by scripts only and not bundled into the app.)

The core reports FFmpeg 7.1.6, Emscripten 3.1.61, SIMD (`-msimd128`), pthreads, disabled network/GPL/nonfree, and file-only input/output protocols. It replaces the single-thread FFmpeg 5.1.4 core with the same component flags, so the enabled decoders, demuxers, encoders, muxers and filters are unchanged.

FFmpeg 7.x runs each command across several threads. Each loaded core starts a pool of 32 nested workers and reserves a fixed 1 GiB shared WASM memory, which the system commits only as it is touched. The page must be cross-origin isolated.

## Reported configuration

```text
    --target-os=none
    --arch=x86_32
    --enable-cross-compile
    --disable-asm
    --disable-stripping
    --disable-programs
    --disable-doc
    --disable-debug
    --disable-runtime-cpudetect
    --disable-autodetect
    --nm=emnm
    --ar=emar
    --ranlib=emranlib
    --cc=emcc
    --cxx=em++
    --objcc=emcc
    --dep-cc=emcc
    --extra-cflags='-I/opt/include -O3 -msimd128 -sUSE_PTHREADS -pthread'
    --extra-cxxflags='-I/opt/include -O3 -msimd128 -sUSE_PTHREADS -pthread'
    --disable-gpl
    --disable-nonfree
    --disable-everything
    --disable-autodetect
    --disable-doc
    --disable-network
    --disable-postproc
    --disable-programs
    --enable-avutil
    --enable-avcodec
    --enable-avformat
    --enable-avfilter
    --enable-swresample
    --enable-libmp3lame
    --enable-libvorbis
    --enable-libopus
    --enable-zlib
    --enable-protocol=file
    --enable-encoder='pcm_s16le,pcm_s24le,pcm_s32le'
    --enable-encoder='pcm_s16be,pcm_s24be,pcm_s32be'
    --enable-encoder=pcm_f32le
    --enable-encoder='adpcm_ima_wav,adpcm_ms,adpcm_yamaha'
    --enable-encoder='flac,alac,aac,ac3,wmav2'
    --enable-encoder='libmp3lame,libvorbis,libopus'
    --enable-muxer='wav,aiff,flac,ipod,mp3,ogg,opus,adts,webm,asf,ac3,pcm_s16le'
    --enable-demuxer='wav,aiff,flac,mp3,ogg,matroska,mov,aac,ac3,asf'
    --enable-parser='aac,ac3,flac,mpegaudio,opus,vorbis'
    --enable-decoder='pcm_s8,pcm_u8,pcm_s16le,pcm_s16be,pcm_s24le,pcm_s24be'
    --enable-decoder='pcm_s32le,pcm_s32be,pcm_f32le,pcm_f32be,pcm_f64le,pcm_f64be'
    --enable-decoder='adpcm_ima_wav,adpcm_ms,adpcm_yamaha'
    --enable-decoder='flac,mp3,mp3float,vorbis,opus,aac,alac,ac3'
    --enable-decoder='wmav1,wmav2'
    --enable-filter='acompressor,loudnorm,alimiter'
    --enable-filter='abuffer,abuffersink,aformat,aresample,anull,atrim'
```

## Enabled decoders

```text
 V..... = Video
 A..... = Audio
 S..... = Subtitle
 .F.... = Frame-level multithreading
 ..S... = Slice-level multithreading
 ...X.. = Codec is experimental
 ....B. = Supports draw_horiz_band
 .....D = Supports direct rendering method 1
 ------
 A....D aac                  AAC (Advanced Audio Coding)
 A....D ac3                  ATSC A/52A (AC-3)
 A....D adpcm_ima_wav        ADPCM IMA WAV
 A....D adpcm_ms             ADPCM Microsoft
 A....D adpcm_yamaha         ADPCM Yamaha
 AF...D alac                 ALAC (Apple Lossless Audio Codec)
 AF...D flac                 FLAC (Free Lossless Audio Codec)
 A....D mp3float             MP3 (MPEG audio layer 3) (codec mp3)
 A....D mp3                  MP3 (MPEG audio layer 3)
 A....D opus                 Opus
 A....D pcm_f32be            PCM 32-bit floating point big-endian
 A....D pcm_f32le            PCM 32-bit floating point little-endian
 A....D pcm_f64be            PCM 64-bit floating point big-endian
 A....D pcm_f64le            PCM 64-bit floating point little-endian
 A....D pcm_s16be            PCM signed 16-bit big-endian
 A....D pcm_s16le            PCM signed 16-bit little-endian
 A....D pcm_s24be            PCM signed 24-bit big-endian
 A....D pcm_s24le            PCM signed 24-bit little-endian
 A....D pcm_s32be            PCM signed 32-bit big-endian
 A....D pcm_s32le            PCM signed 32-bit little-endian
 A....D pcm_s8               PCM signed 8-bit
 A....D pcm_u8               PCM unsigned 8-bit
 A....D vorbis               Vorbis
 A....D wmav1                Windows Media Audio 1
 A....D wmav2                Windows Media Audio 2
```

## Provenance and redistribution

`AUDIO-BUILD.md`, `Dockerfile.audio-arm64`, `audio-core-flags.sh`, `build-scripts.patch`, `fftools-n7.1.patch` and `manifest.json` are the build materials supplied with the core. Paths inside them refer to the Audio Lab repository. They pin the source commits of FFmpeg, the ffmpeg.wasm bindings and every external library. The build was not reproduced here, so the pinned versions come from those materials rather than from independent verification of the binary.

The core enables libmp3lame, libvorbis, libopus and zlib, with Ogg linked through the audio libraries. LGPL and the respective permissive library notices apply; the application’s MIT license does not replace them. The texts under `licenses/` were retrieved on 2026-12-23 from the pinned commits (FFmpeg n7.1.6 LGPL-2.1; LAME 2badea1; Ogg 1.3.4; Vorbis 1.3.3; Opus 1.3.1; zlib 1.2.11).

The corresponding source for those commits, together with these build materials, is published as [electron-media-player-ffmpeg-7.1.6-source.zip](https://github.com/Bloomy52/electron-media-player/releases/tag/ffmpeg-core-7.1.6) (SHA-256 `f4e2eda03db1745dab9f82d1a4b43b5082ea625fd1c840f6ae638cc3d3c71cda`). Publish a matching archive whenever the core is updated.

The core remains a separate JS/WASM asset pair. Replacing it requires rebuilding/repackaging the app and signing it where required by the OS. Electron’s existing package-integrity protections remain enabled. Local packaging copies the notice, this audit, the license texts and the build materials into the application resources.
