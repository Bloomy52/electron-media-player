# Supported audio formats

A recognized extension permits file selection; the **probed container and codec** decide whether the contents can play. Tests verify decoded audio reaching the common analysis pipeline, not merely successful detection. These results are from macOS arm64 Electron; native availability may differ on Windows, where the WASM fallback remains available.

| Format         | Extensions      | Default route on tested build                   | Verification                                                                                            |
| -------------- | --------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| MP3            | `.mp3`          | Chromium                                        | Playback/seek verified; WASM fallback also decoded/tested                                               |
| WAV / PCM      | `.wav`          | Chromium for common PCM, WASM on native failure | Supplied 44.1 kHz stereo; generated mono 24-bit and 99 MB 96 kHz/24-bit stereo; native and forced WASM  |
| WMA 1 / WMA 2  | `.wma`          | WASM                                            | Supplied WMA 2; generated WMA 1; continuous playback/seek/end tests                                     |
| ASF audio      | `.asf`          | WASM for supported WMA codecs                   | WMA 2 in ASF decoded and played                                                                         |
| FLAC           | `.flac`         | Chromium                                        | Actual FLAC and 96 kHz FLAC decoded natively and with forced WASM                                       |
| Ogg Vorbis     | `.ogg`, `.oga`  | Chromium                                        | Both extension fixtures played; forced WASM also tested                                                 |
| Raw AAC / ADTS | `.aac`          | Chromium when available                         | Native and forced WASM playback/seek; initial duration may be estimated                                 |
| MPEG-4 AAC     | `.m4a`          | Chromium when available                         | Supplied 32 kHz AAC, including tags and JPEG artwork                                                    |
| Apple Lossless | `.m4a`          | WASM                                            | Supplied ALAC played, paused/resumed and sought                                                         |
| AIFF PCM       | `.aif`, `.aiff` | WASM                                            | Supplied big-endian PCM AIFF played and sought; `.aif` is accepted as the same format's extension alias |
| Opus           | `.opus`         | Chromium                                        | Ogg Opus played natively and with forced WASM                                                           |

`Title Theme.flac` in the local fixtures is a WAV/PCM file despite its extension. The app detects it correctly; genuine FLAC verification uses the separately generated FLAC fixtures. The source music and generated fixtures remain local, are not committed, and do not ship in application packages.

## Limits and unsupported variants

- **Not supported:** WMA Professional, WMA Lossless, WMA Voice, Monkey's Audio, WavPack, and DRM-protected Windows Media. Their decoders are absent from the supplied core; no capability is implied by `.wma`/`.asf` alone.
- The required support is for the audio codecs listed above, not every possible codec that can inhabit those containers. Unrecognized/no-audio/corrupt streams return explicit errors.
- The supplied decoder also lists some ADPCM and AC-3 capabilities, but those are not additional advertised or verified product formats here.
- Playback is stereo output, with mono duplication/upmix and FFmpeg downmix/resampling as needed. Bit-exact passthrough, multichannel output and gapless album transitions are not promised.
- Each selected file is limited to 200 MB. Encoded blob/File storage and the session playlist remain distinct from the fixed eight-second PCM buffer.
- Seek positions use FFmpeg's accurate seeking with preroll, subject to codec/container granularity. Raw AAC duration can remain approximate until decoded EOF establishes the sample count.
- Windows runtime, human listening output and sessions lasting hours still need manual validation. The current measurements and stress checks are not a claim of identical performance across systems.
