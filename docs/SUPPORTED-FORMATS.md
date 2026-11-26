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
| Standard MIDI  | `.mid`, `.midi` | SpessaSynth Core worker with a local SF2        | Both local MIDI/SF2 pairs exercise playback, including the melodic-only Channel 10 fallback             |

`Title Theme.flac` in the local fixtures is a WAV/PCM file despite its extension. The app detects it correctly; genuine FLAC verification uses the separately generated FLAC fixtures. The source music and generated fixtures remain local, are not committed, and do not ship in application packages.

## Limits and unsupported variants

- **Not supported:** WMA Professional, WMA Lossless, WMA Voice, Monkey's Audio, WavPack, and DRM-protected Windows Media. Their decoders are absent from the supplied core; no capability is implied by `.wma`/`.asf` alone.
- The required support is for the audio codecs listed above, not every possible codec that can inhabit those containers. Unrecognized/no-audio/corrupt streams return explicit errors.
- The supplied decoder also lists some ADPCM and AC-3 capabilities, but those are not additional advertised or verified product formats here.
- Playback is stereo output, with mono duplication/upmix and FFmpeg downmix/resampling as needed. Bit-exact passthrough, multichannel output and gapless album transitions are not promised.
- Each selected file is limited to 200 MB. Encoded blob/File storage and the session playlist remain distinct from the fixed eight-second PCM buffer.
- Seek positions use FFmpeg's accurate seeking with preroll, subject to codec/container granularity. Raw AAC duration can remain approximate until decoded EOF establishes the sample count.
- Windows runtime, human listening output and sessions lasting hours still need manual validation. The current measurements and stress checks are not a claim of identical performance across systems.

## Embedded loop metadata

Embedded looping is opt-in in Playback options. Format support alone never enables it.

| Container          | Accepted metadata                                        | Frame convention                                                                             |
| ------------------ | -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| RIFF PCM/float WAV | `smpl`, first supported forward integral indefinite loop | Source frames; inclusive stored end becomes exclusive end + 1; checked against PCM data size |
| AIFF / AIFF-C      | `MARK` + `INST`, forward sustain loop mode 1             | Marker boundaries; end is exclusive; release loops ignored                                   |
| FLAC               | Vorbis comment block                                     | STREAMINFO rate/frame count                                                                  |
| Ogg Vorbis         | Vorbis comment packet, including multi-page packets      | Source sample rate, final EOS granule frame bound                                            |
| Ogg Opus           | `OpusTags`                                               | 48 kHz decoded frames after pre-skip, regardless of informational input sample rate          |

Comments recognize case-insensitive `LOOPSTART` with `LOOPEND` and/or `LOOPLENGTH`. Values must be nonnegative decimal integers in frames. End is exclusive; length is end minus start. If both are supplied they must agree. Conflicting duplicate tags, incomplete pairs, invalid/out-of-range positions and unknown units disable embedded looping with a reason. These tags are common application conventions, not official container loop standards. Identical duplicate values are accepted. No loop tags are guessed from extensions, arbitrary cue markers, timestamps, or unrelated tag names.

Unsupported WAV modes/fractional positions/finite repeat counts are skipped. The first supported definition wins; invalid bounds on that selected definition reject looping rather than silently selecting another. Ambiguous multiple `smpl` or AIFF `INST` chunks reject. AIFF alternating/unknown sustain modes and release loops are not implemented. Ogg chained/multiplexed streams, missing final granules and metadata exceeding a 16 MiB read budget are unavailable for embedded loops. Compressed WAV loop validation is not advertised; PCM/float frame counts are required.

MP3, AAC, ALAC/MPEG-4 and WMA/ASF retain ordinary playback and whole-track repeat. No undocumented custom loop fields in those formats are implemented.

Native seeks can introduce gaps and drift. Sub-100 ms loops use the existing WASM route. PCM output rounds boundaries to output-device frames (at least one output frame for a valid region); source and device rates can differ. Decoder preroll, resampling, codec priming/padding, source endpoint discontinuities and underruns can affect audible joins. There is no automatic crossfade or sample-accuracy guarantee. Actual loop playback was verified on macOS arm64 Electron 45: WAV, FLAC, Vorbis and Opus with native and forced WASM routes; AIFF through WASM. Local Electrodrome smpl markers also completed full region cycles on both routes. Two-second generated PCM cycles stayed within 0.3 ms in observed renderer notifications; native cycles commonly added about 10 ms. These are notification timing measurements, not acoustic latency or sample-identity measurements. Detailed local results are in `plans/EMBEDDED_AUDIO_LOOPS.md`.
