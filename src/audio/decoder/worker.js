import { FloatWavStream } from './wav-stream.cjs';
import { metadataFromProbe } from '../formats.cjs';
const coreURL = new URL('../../../ffmpeg/ffmpeg-core.js', import.meta.url);
const wasmURL = new URL('../../../ffmpeg/ffmpeg-core.wasm', import.meta.url);
let core;
let initial;
let logs = [];
let calls = 0;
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
        if (!message.startsWith('Aborted')) {
          logs.push(message);
          if (logs.length > 24) logs.shift();
        }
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
  const code = (probe ? core.ffprobe : core.exec)(...args);
  return code;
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
      const parser = new FloatWavStream((pcm) => {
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
      });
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
      const preroll = Math.min(2, data.position);
      const args = [
        '-v',
        'error',
        '-ss',
        String(data.position - preroll),
        '-i',
        '/input/media',
        '-ss',
        String(preroll),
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
        '-c:a',
        'pcm_f32le',
        '-f',
        'wav',
        '/pcm',
      ];
      const code = run(args);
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
    self.postMessage({ id, error: error.message || String(error) });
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
