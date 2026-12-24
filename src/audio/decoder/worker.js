import { readLoopMetadata } from '../loop-metadata.cjs';
import { FloatWavStream } from './wav-stream.cjs';
import { hasMidiHeader, metadataFromProbe } from '../formats.cjs';
const coreURL = new URL(
  '../../../vendor/ffmpeg/ffmpeg-core.js',
  import.meta.url,
);
const wasmURL = new URL(
  '../../../vendor/ffmpeg/ffmpeg-core.wasm',
  import.meta.url,
);
let core;
let initial;
let logs = [];
let calls = 0;
const commandArguments = new Map();
async function initialize() {
  if (!initial)
    initial = (async () => {
      const { default: create } = await import(
        /* webpackIgnore: true */ coreURL.href
      );
      core = await create({
        mainScriptUrlOrBlob: `${coreURL.href}#${btoa(JSON.stringify({ wasmURL: wasmURL.href }))}`,
      });
      core.setLogger(({ message }) => {
        logs.push(message);
        if (logs.length > 24) logs.shift();
      });
      core.FS.mkdir('/input');
    })();
  await initial;
}
function run(args, probe = false) {
  logs = [];
  core.reset();
  if (probe) core.setTimeout(10000);
  calls++;
  if (probe) return core.ffprobe(...args);
  // The supplied wrapper has no exported free(). Reuse argv for identical loop
  // commands so indefinite playback cannot leak a fresh allocation each cycle.
  // DecoderClient recycles this worker after completed/cancelled commands.
  const strings = [...core.DEFAULT_ARGS, ...args];
  const key = JSON.stringify(strings);
  let argv = commandArguments.get(key);
  if (!argv) {
    argv = core.stringsToPtr(strings);
    commandArguments.set(key, argv);
  }
  // FFmpeg 7.x returns its exit code; only a real crash throws.
  return core._ffmpeg(strings.length, argv);
}
function probeJSON(args) {
  const chunks = [];
  let size = 0;
  let oversized = false;
  const device = core.FS.makedev(80, 1);
  core.FS.registerDevice(device, {
    open(stream) {
      stream.seekable = false;
    },
    write(_stream, buffer, offset, length) {
      size += length;
      if (size > 12 * 1024 * 1024) {
        oversized = true;
        throw new core.FS.ErrnoError(22);
      }
      chunks.push(buffer.slice(offset, offset + length));
      return length;
    },
  });
  core.FS.mkdev('/meta.json', device);
  try {
    run(
      [
        '-v',
        'error',
        ...args,
        '-of',
        'json',
        '-o',
        '/meta.json',
        '/input/media',
      ],
      true,
    );
    if (oversized) throw new Error('Metadata exceeds the 12 MB safety limit');
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new Error(
      oversized
        ? error.message
        : logs.join('\n') ||
            'Cannot read audio metadata. The file may be corrupt, unsupported or DRM-protected.',
    );
  } finally {
    core.FS.unlink('/meta.json');
    delete core.FS.devices[device];
  }
}
function artwork(probe) {
  const cover = probe.streams.find(
    (item) =>
      item.disposition?.attached_pic &&
      ['mjpeg', 'png'].includes(item.codec_name),
  );
  if (!cover) return null;
  const args = [
    '-select_streams',
    String(cover.index),
    '-read_intervals',
    '%+#1',
    '-show_packets',
  ];
  const info = probeJSON([...args, '-show_entries', 'packet=size']);
  if (
    !(
      Number(info.packets?.[0]?.size) > 0 &&
      Number(info.packets[0].size) <= 2 * 1024 * 1024
    )
  )
    return null;
  const data = probeJSON([
    ...args,
    '-show_entries',
    'packet=data',
    '-show_data',
  ]).packets?.[0]?.data;
  if (!data) return null;
  const hex = data
    .split('\n')
    .map((line) =>
      line.includes(': ')
        ? line.split(': ')[1].split('  ')[0].replace(/\s/g, '')
        : '',
    )
    .join('');
  if (
    hex.length > 4 * 1024 * 1024 ||
    hex.length % 2 ||
    !/^[a-f\d]+$/i.test(hex)
  )
    return null;
  const bytes = Uint8Array.from(hex.match(/../g), (part) => parseInt(part, 16));
  return {
    bytes,
    mime: cover.codec_name === 'png' ? 'image/png' : 'image/jpeg',
  };
}
self.onmessage = async ({ data }) => {
  const { id, op, file } = data;
  let mounted = false;
  try {
    if (op === 'loops' && data.codec !== 'midi') {
      self.postMessage({ id, result: await readLoopMetadata(file) });
      return;
    }
    if (
      (op === 'probe' && (await hasMidiHeader(file))) ||
      ((op === 'stream' || op === 'loops') && data.codec === 'midi')
    ) {
      const { probeMidi, readMidiLoop, streamMidi } = await import(
        /* webpackMode: "eager" */ './midi.mjs'
      );
      let result;
      if (op === 'probe') result = await probeMidi(file);
      else if (op === 'loops') result = await readMidiLoop(file);
      else result = await streamMidi(data);
      self.postMessage({ id, result });
      return;
    }
    await initialize();
    if (op === 'audit') {
      const result = {};
      for (const flag of [
        '-version',
        '-buildconf',
        '-decoders',
        '-demuxers',
        '-protocols',
        '-L',
      ]) {
        run([flag]);
        result[flag] = logs.join('\n');
      }
      self.postMessage({ id, result });
      return;
    }
    core.FS.mount(
      core.FS.filesystems.WORKERFS,
      { blobs: [{ name: 'media', data: file }] },
      '/input',
    );
    mounted = true;
    if (op === 'probe') {
      core.setTimeout(10000);
      const probe = probeJSON(['-show_format', '-show_streams']);
      const result = metadataFromProbe(probe, file.name);
      try {
        result.artwork = artwork(probe);
      } catch {
        result.artwork = null;
        result.metadataWarning = 'Album artwork could not be read';
      }
      self.postMessage(
        {
          id,
          result,
          metrics: {
            descriptors: core.FS.streams.filter(Boolean).length,
            heap: core.HEAPU8.byteLength,
            calls,
          },
        },
        result.artwork ? [result.artwork.bytes.buffer] : [],
      );
    } else if (op === 'stream') {
      const controls = new Int32Array(data.buffer, 0, 8);
      const samples = new Float32Array(data.buffer, 32);
      const capacity = samples.length / 2;
      let waitMs = 0;
      let frames = 0;
      const started = performance.now();
      const writePCM = (pcm) => {
        let offset = 0;
        while (offset < pcm.length) {
          if (Atomics.load(controls, 4)) throw new core.FS.ErrnoError(29);
          const free = capacity - Atomics.load(controls, 2);
          if (!free) {
            const t = performance.now();
            Atomics.wait(controls, 2, capacity, 100);
            waitMs += performance.now() - t;
            continue;
          }
          const write = Atomics.load(controls, 1);
          const count = Math.min(
            free,
            capacity - write,
            (pcm.length - offset) / 2,
          );
          samples.set(pcm.subarray(offset, offset + count * 2), write * 2);
          Atomics.store(controls, 1, (write + count) % capacity);
          Atomics.add(controls, 2, count);
          offset += count * 2;
          frames += count;
        }
      };
      let segmentFrames = 0;
      let segmentLimit = Infinity;
      let parser;
      let cachedParts = null;
      let loopCache = null;
      const resetParser = () => {
        segmentFrames = 0;
        parser = new FloatWavStream((pcm) => {
          const count = Math.min(pcm.length / 2, segmentLimit - segmentFrames);
          if (count > 0) writePCM(pcm.subarray(0, count * 2));
          if (count > 0 && cachedParts)
            cachedParts.push(pcm.slice(0, count * 2));
          segmentFrames += count;
        });
      };
      const device = core.FS.makedev(80, 0);
      core.FS.registerDevice(device, {
        open(stream) {
          stream.seekable = false;
        },
        write(_stream, buffer, offset, length) {
          parser.write(buffer.subarray(offset, offset + length));
          return length;
        },
      });
      core.FS.mkdev('/pcm', device);
      let position = data.position;
      let code;
      do {
        const loop = data.loop;
        const end = loop?.endFrameExclusive / loop?.sampleRate;
        if (loop && position >= end)
          position = loop.startFrame / loop.sampleRate;
        if (loopCache) {
          writePCM(loopCache);
          continue;
        }
        const loopStart = loop ? loop.startFrame / loop.sampleRate : 0;
        cachedParts =
          loop && position === loopStart && end - loopStart <= 2 ? [] : null;
        const preroll = Math.min(2, position);
        segmentLimit = loop
          ? Math.max(
              Math.round(end * data.rate),
              Math.round(loopStart * data.rate) + 1,
            ) - Math.round(position * data.rate)
          : Infinity;
        resetParser();
        const args = [
          '-v',
          'error',
          '-ss',
          String(position - preroll),
          '-i',
          '/input/media',
          ...(!loop ? ['-ss', String(preroll)] : []),
          '-map',
          '0:a:0',
          '-vn',
          '-sn',
          '-dn',
          '-map_metadata',
          '-1',
          '-ac',
          '2',
          '-ar',
          String(data.rate),
        ];
        if (loop) {
          const first = Math.round(preroll * data.rate);
          args.push(
            '-af',
            `aresample=${data.rate},atrim=start_sample=${first}:end_sample=${first + segmentLimit}`,
          );
        }
        args.push('-c:a', 'pcm_f32le', '-f', 'wav', '/pcm');
        code = run(args);
        if (Atomics.load(controls, 4) || code !== 0) break;
        if (loop && segmentFrames !== segmentLimit)
          throw new Error('Decoder could not reach the embedded loop endpoint');
        if (!loop) break;
        if (cachedParts) {
          loopCache = new Float32Array(segmentFrames * 2);
          let offset = 0;
          for (const part of cachedParts) {
            loopCache.set(part, offset);
            offset += part.length;
          }
          cachedParts = null;
        }
        position = loop.startFrame / loop.sampleRate;
      } while (!Atomics.load(controls, 4));
      core.FS.unlink('/pcm');
      const cancelled = !!Atomics.load(controls, 4);
      if (!cancelled && code !== 0)
        throw new Error(logs.join('\n') || 'Audio decoding failed');
      if (
        !cancelled &&
        frames === 0 &&
        !(
          data.position > 0 &&
          Number.isFinite(data.duration) &&
          data.position >= data.duration - 0.1
        )
      )
        throw new Error(
          'No audio samples could be decoded. The file may be corrupt or protected.',
        );
      Atomics.store(controls, 5, 1);
      self.postMessage({
        id,
        result: { cancelled, frames },
        metrics: {
          frames,
          waitMs,
          activeMs: performance.now() - started - waitMs,
          descriptors: core.FS.streams.filter(Boolean).length,
          heap: core.HEAPU8.byteLength,
          calls,
        },
      });
    } else throw new Error('Unknown decoder operation');
  } catch (error) {
    if (
      op === 'stream' &&
      data.buffer &&
      Atomics.load(new Int32Array(data.buffer, 0, 8), 4)
    )
      self.postMessage({ id, result: { cancelled: true, frames: 0 } });
    else
      self.postMessage({
        id,
        error: error.message || String(error),
        // A trapped or aborted core cannot run again; the client replaces it.
        crashed: error instanceof WebAssembly.RuntimeError,
      });
  } finally {
    if (mounted) core.FS.unmount('/input');
    if (core) delete core.FS.devices[core.FS.makedev(80, 0)];
    try {
      if (core?.FS.analyzePath('/pcm').exists) core.FS.unlink('/pcm');
    } catch {
      /* decoder may have failed before creating its device */
    }
  }
};
