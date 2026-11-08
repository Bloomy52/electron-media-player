# Supplied FFmpeg core audit

Inspected locally using the supplied WASM module; no Audio Lab files were modified.

- `ffmpeg/ffmpeg-core.js` SHA-256: `faa9e7a2de9da9c6a87893bb099cdaa861a5f5630b228033d31c200a7b189821`
- `ffmpeg/ffmpeg-core.wasm` SHA-256: `2b797d15cd2c4f60c29c43d22a52f5198ce9ebeb8de2ba6fec6b7ea1f90e0944`

The core reports FFmpeg 5.1.4, Emscripten 3.1.61, SIMD (`-msimd128`), disabled pthreads/network/GPL/nonfree, and file-only input/output protocols. Internal WASM memory is non-shared; the application’s PCM ring is a separate JavaScript SharedArrayBuffer. No WASM rebuild or binary/wrapper patch was required.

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
    --extra-cflags='-I/opt/include -O3 -msimd128'
    --extra-cxxflags='-I/opt/include -O3 -msimd128'
    --disable-pthreads
    --disable-w32threads
    --disable-os2threads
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

The supplied NOTICE.md is preserved. FFmpeg source is pinned there to n5.1.4 and bindings to f876f907c7e9b9bf51d4ed0b913a855a63ae63fc. The core enables libmp3lame, libvorbis, libopus and zlib, with Ogg linked through the audio libraries. LGPL and the respective permissive library notices apply; the application’s MIT license does not replace them.

Upstream license texts are included under licenses/ (FFmpeg n5.1.4 LGPL-2.1; LAME upstream master COPYING (retrieved 2026-11-07); Ogg 1.3.5; Vorbis 1.3.7; Opus 1.5.2; zlib 1.3.1). These are identified reference sources for the license texts, **not a claim that those external-library versions were established for the supplied binary**. Its external dependency versions and complete original Audio Lab build recipe/source archive were not supplied. Before public redistribution, preserve or obtain the exact corresponding source/build materials, dependency copyright notices and relinking/replacement information required by the applicable licenses. Do not present this audit as a complete reproduction of the original build. No public release or upload was performed.

The core remains a separate JS/WASM asset pair. Replacing it requires rebuilding/repackaging the app and signing it where required by the OS. Electron’s existing package-integrity protections remain enabled. Local packaging copies NOTICE.md, this audit and license texts into the application resources.
