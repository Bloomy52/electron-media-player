# Audio playback and decoder architecture

## One playback contract

`AudioEngine` is the shared EventTarget used by the renderer and all WMP presentations. Its `audio` property is a compatibility alias to the engine, **not** an HTMLAudioElement. Consumers use `load(track)`, `play()`, `pause()`, `stop()`, `seek(seconds)`, `clear()`, `volume`, `muted`, `duration`, `currentTime`, `paused`, `ended`, events and `destroy()`. The engine alone owns its internal `element`. A track contains a local `File`, its blob URL and separately probed metadata.

There is one AudioContext, a shared volume gain, an equalizer headroom gain/ten peaking filters and one AnalyserNode. Native, WASM and MIDI playback pass through the same AudioWorklet:

```text
Local File → bounded metadata worker → detected container/codec + metadata
                                      ↓
                  Chromium native decoder OR FFmpeg / MIDI streaming worker
                         ↓                         ↓
                  MediaElementSource       shared PCM ring
                         └────────────┬────────────┘
                               PCM AudioWorklet
                                      ↓
                              Volume GainNode
                                      ↓
                         EQ headroom + ten BiquadFilters
                                      ↓
                                AnalyserNode → visualizations
                                      ↓
                               audio destination
```

Chromium is selected using detected codec/container, `canPlayType`, and actual playback. An actual native decoding rejection switches that same track to WASM; extensions alone never decide its codec. AIFF, ALAC and WMA deliberately use the verified WASM route. The supported codec allowlist excludes the unavailable Windows Media variants and unsupported future formats.

## Continuous decoding with the supplied command API

The supplied core is used unmodified. FFmpeg 7.x runs demuxing, decoding, filtering and output on its own threads, while the decoder worker blocks until the command returns. File reads and PCM writes are still handled on the decoder worker. Its JS filesystem has WORKERFS and custom output devices. WORKERFS reads slices of the local File through FileReaderSync in the dedicated decoder worker, so compressed input is not copied into WASM MEMFS.

With embedded looping disabled, a single FFmpeg command runs continuously for the current play/seek interval. Output is a **non-seekable filesystem device**, not a temporary whole-track WAV file. It emits float32 WAV headers followed by PCM bytes. A small incremental header parser strips the header, preserves partial stereo frames and writes samples into an eight-second shared ring. It does not retain a converted file. Only a small write fragment is retained while the producer is blocked.

The core has a float32 encoder but no raw float32 muxer, which is why the device uses the WAV framing protocol. This framing never becomes an on-disk or full-track in-memory WAV. Ordinary playback requires no segment concatenation or cross-segment timing repair.

The worker sleeps with `Atomics.wait` when the ring is full. The worklet never blocks: it copies available PCM, advances a consumed-sample counter and notifies the producer of free space. When empty, it outputs silence and freezes the media sample clock until data returns. Pausing stops consumption while allowing bounded prefetch. End-of-track occurs only after FFmpeg reaches EOF **and the ring has been consumed**.

Seek/track changes invalidate an epoch, signal cancellation in shared memory, and discard obsolete queues. The custom output device returns an I/O error on cancellation, allowing FFmpeg to exit and free its C resources rather than throwing through WASM or decoding the obsolete whole track. Only the latest queued stream request is retained. Normal seeks keep the worker/module; it seeks before the input with up to two seconds of decoder preroll and trims to the requested time. Codec/container seek granularity and priming still apply; this is not a claim of sample-exact seeking for every codec.

A separate, serialized FFprobe worker keeps metadata requests responsive while a playback command is blocked on backpressure. Playback owns a current decoder and, when preparing a PCM handoff, one successor decoder; metadata uses its separate worker. Canceled successors wait for worklet acknowledgement before their workers are destroyed, so an already audible handoff can be promoted safely. Worker/module resources are reused; CLI argv allocation in the supplied wrapper is bounded by recycling the worker between commands after 128 calls; a crashed core is also replaced. Each loaded core reserves a fixed 1 GiB of shared WASM memory (committed only as it is touched) and a pool of 32 nested workers. A metadata watchdog terminates stuck jobs after 15 seconds; a playback watchdog does the same for prolonged underruns while playing. Shutdown terminates workers, cancels their rings, disconnects nodes, closes the context and revokes track/artwork URLs.

## MIDI synthesis

The metadata worker recognizes the Standard MIDI header and uses SpessaSynth
Core to read the sequence duration. The playback worker synthesizes against
the selected SF2 into the same PCM ring. New seeks reconstruct MIDI state and
reuse the SoundFont bytes from the current playback session. The core is
disposed after each canceled or finished render. Embedded MIDI loops use
explicit marker pairs and integrate the tempo map into integer microseconds.
The worker stops rendering at the device-frame endpoint and rebuilds the
synthesizer’s MIDI state at the original start tick before continuing. The
worklet wraps the displayed position at the same device frame.
The main process resolves and validates SoundFonts by registered track ID.

## PCM representation and timing

- Wire/ring format: **interleaved little-endian IEEE float32 stereo**, two samples per frame (`L, R, L, R, …`).
- Output sample rate: the AudioContext's actual sample rate. FFmpeg/libswresample handles conversion and mono/stereo conversion; multichannel inputs are downmixed to stereo.
- Ring layout: eight Int32 control words (read index, write index, available frame count, reserved, cancel flag, EOF flag, underrun count, reserved), then interleaved Float32 samples. Indices wrap within capacity; the worklet's double-precision consumed-frame count tracks media position.
- At 48 kHz, each eight-second ring is 3,072,032 bytes including control words; PCM prebuffering permits one successor ring alongside the current ring. No PCM is queued without this fixed capacity.
- Float headroom is preserved through the worklet and gain stage; invalid non-finite samples become silence. The adapter does not hard-clip before volume is applied.
- An otherwise successful decode producing no PCM is a playback error (except a legitimate seek to the end), not a pretend completed track. Retrying a failed PCM stream starts a fresh decode at its position.
- Current time comes from frames actually consumed, not decoding progress, elapsed wall time or the ring's write position. FFprobe supplies initial duration; native playback refines it from the media element, and WASM refines it when decoded EOF/frame count is known. Raw AAC duration can initially be an estimate.

## Metadata and artwork

FFprobe extracts container, codec, duration, bitrate, sample rate, channel count, title, artist, album, genre and track number without decoding an entire track. Tags are case-normalized and rendered with textContent. Missing tags fall back to the filename. A separate bounded packet probe extracts attached JPEG/PNG artwork without enabling video decoding. Artwork is limited to 2 MB; metadata JSON output is capped at 12 MB through another filesystem device. Unreadable artwork can be omitted while retaining valid audio metadata.

The 200 MB per-file bound remains. Main-process picker/drop registration persists authorized file references and fingerprints, rather than loading the whole collection. Renderer playback reads only validated existing IDs and retains a small file/blob cache; metadata bytes are released after worker probing. Files changed during a probe cannot overwrite a newer scan fingerprint. Artwork is persisted separately and cached for visible entries. The main catalog uses atomic snapshots and revisioned metadata journal updates, with no full-catalog rewrite per metadata result. Queue/playlists reference IDs; original audio remains untouched. See the README for scanning, persistence and missing-file behavior.

## Track transitions and playback policy

Shuffle/repeat and queue history live outside the audio engine. The renderer resolves the planned successor and can call `prepareNext(track)` during PCM playback. At EOF, a ready successor ring fills the remainder of the same worklet render quantum, resets the media frame clock, marks PCM analysis discontinuous and emits `tracktransition`. The engine promotes the prepared decoder/File without another AudioContext or media reload. Source epochs are monotonic even when reservations are cancelled. A cancellation acknowledgement distinguishes an unused successor from one whose samples have already played; seek/clear/error paths cancel resources appropriately.

Native successors cache their input File/blob, but use Chromium's ordinary boundary. Gapless output is conditional on a ready PCM successor; codec padding, unready inputs and native transitions can still produce gaps. EQ is downstream of the historical PCM tap and upstream of the custom analyser. The ten bands use smooth gain changes and boost headroom; Flat is unity gain.

Media Session publishes track/position state and play/pause/stop/seek/track actions. Optional native media-key bindings cover PCM output too, report conflicts/permission failures and unregister when disabled/no track/window close. One application instance owns each profile to prevent competing library writers.

## Electron asset loading and isolation

All decoder/worklet assets are emitted locally by webpack. Development uses COOP `same-origin` and COEP `require-corp`. Packaged builds use the secure standard `wmp://app/` protocol with the same headers. Its handler confines reads to the packaged renderer directory, validates the host/path and exposes no filesystem API to the renderer. This makes SharedArrayBuffer available without enabling Node, or disabling the sandbox. The FFmpeg core needs it too: its threads share WASM memory.

Packaged preferences now belong to the `wmp://app/` origin. Settings from an older `file://` packaged build are not automatically migrated; choose them once after upgrading. The development origin is unchanged.

The CSP permits same-origin workers and the narrow `wasm-unsafe-eval` capability required for WebAssembly; arbitrary `unsafe-eval`, remote decoder CDNs and unrestricted renderer filesystem/command access remain disabled. Context isolation, sandboxing, window-navigation restrictions and Electron integrity fuses remain enabled. The FFmpeg C protocol list is file-only; its virtual file input is the supplied File.

## Shared historical PCM integration boundary

`engine.subscribePCM(callback)` returns an unsubscribe function. It receives the common worklet output before volume and EQ, for native and WASM paths alike:

```js
const unsubscribe = engine.subscribePCM(
  ({ data, sampleRate, channels, position, discontinuity }) => {
    // data: interleaved Float32Array, 2048 stereo frames per normal block
    // A later consumer may feed its own audio-analysis front end here.
  },
);
```

The tap is disabled by default, allows only one outstanding transferred message, and marks discontinuities if the renderer cannot keep up. A consumer must reset its analysis history on seek/discontinuity. Position is provided from the shared playback clock. The custom visualization AnalyserNode measures the post-volume/EQ output; the optional PCM tap intentionally preserves pre-gain samples.

This matches the interleaved stereo float32 input shape documented by [WMP Legacy Visualizers' PCM producer](https://github.com/ryancircelli/wmp-legacy-visualizers/blob/master/visualizers/README.md). The pinned standalone library is integrated locally; its historical algorithms remain unchanged.

## Core provenance

See [the supplied notice](../vendor/ffmpeg/NOTICE.md), [the core audit](../vendor/ffmpeg/AUDIT.md), and [upstream license texts](../vendor/ffmpeg/licenses). The adapter uses the supplied FFmpeg 7.1.6/Emscripten 3.1.61 core unchanged, with no native FFmpeg playback dependency. The build recipe and pinned source commits are kept beside it. The corresponding source is [published as a release](https://github.com/Bloomy52/electron-media-player/releases/tag/ffmpeg-core-7.1.6).

## Embedded loop points

`readLoopMetadata(Blob)` in `loop-metadata.cjs` parses independently of the UI, using bounded slices to skip audio payloads. A metadata-only decoder-worker operation runs without initializing FFmpeg. It returns `{loop, warnings}`; loop records are `{enabled:false, startFrame, endFrameExclusive, sampleRate, source}`. Source positions remain integer frames. Mode preference (`off` / `embedded`) is separate from these transient per-track records; whole-track/all-track repeat remains existing queue policy. Source tokens reject late metadata after a track change. Embedded-mode startup waits for metadata so a short track cannot end before detection. No marker bounds are persisted or reused across unrelated tracks.

`setLoopMode()` is part of the shared AudioEngine contract. Enabled validated loops suppress queue prebuffering, track-ended notifications and playlist advancement at loop boundaries. `loopchange` updates availability and `loopcycle` reports a wrap. Pause freezes consumption; stop seeks to zero; seek at/past an active endpoint normalizes to the start. Mode changes restart the current PCM stream at its consumed position with a fresh epoch, flushing previously prefetched samples. Off lets normal EOF and queue behavior resume.

The native route checks the endpoint on a 10 ms timer only while playing, and on native timeupdate/ended. Media-element seeks preserve the shared graph and PCM tap. A late ended event from a preceding seek is suppressed while looping. Sub-100 ms regions use the existing PCM fallback. Native seek/rebuffer latency can produce gaps/drift.

For PCM, the existing worker first decodes from the requested position to the loop end, then repeatedly decodes the region with input seek and up to two seconds preroll. The supplied `aresample`/`atrim` filters select exact requested **output frame counts**; plain timestamp `-ss/-t` shortened Vorbis segments in testing. A region up to two seconds is cached after one complete region decode; longer loops remain streamed. The producer sleeps on the same eight-second ring. CLI argument allocations are reused for identical commands because the supplied core wrapper has no exported free function; the normal client still recycles workers between completed/cancelled jobs. The FFmpeg files/build remain unchanged.

The worklet wraps the consumed frame clock at the corresponding rounded output-frame boundary within a render quantum, without inserting silence when buffered data is ready. Valid regions shorter than one output frame occupy one output frame. Very short-loop cycle messages are batched per quantum to bound message traffic. Neither decoder nor visualization algorithms run on the audio thread. Historical PCM taps and post-EQ custom analysis observe the same actual output. This frame-count contract is not a claim of bit-exact source seeking, universal gapless loops or click-free joins; resampling, codec priming, starvation and discontinuous source samples still matter.

See [supported loop metadata](SUPPORTED-FORMATS.md#embedded-loop-metadata) for details. Audio Lab's full-buffer AudioBufferSourceNode player, crossfade preparation and export service were reviewed but not introduced here.

The reference review covered [Audio Lab audioMetadata.ts](https://github.com/Bloomy52/audio-lab/blob/main/src/utils/audioMetadata.ts) (blob `0ef93776707b561d419137624b6a994d72e75c80`), [audioPlayer.ts](https://github.com/Bloomy52/audio-lab/blob/main/src/utils/audioPlayer.ts), [LoopStudio.tsx](https://github.com/Bloomy52/audio-lab/blob/main/src/components/LoopStudio.tsx), [ffmpegService.ts](https://github.com/Bloomy52/audio-lab/blob/main/src/services/ffmpegService.ts) and [prepareAudio.ts](https://github.com/Bloomy52/audio-lab/blob/main/src/utils/prepareAudio.ts). Container/endpoint/comment algorithms and detected-versus-enabled separation were adapted. Whole-file reads, permissive conversion of unsupported WAV modes, last-tag-wins conflicts and full-buffer playback were replaced to preserve this player's validation policy, bounded memory, shared graph and streaming cancellation. Crossfade/export preparation is not part of playback. Audio Lab was not modified.
