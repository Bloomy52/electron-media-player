const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { FloatWavStream } = require('../src/audio/decoder/wav-stream.cjs');
const {
  metadataFromProbe,
  acceptsFile,
  nativeMime,
} = require('../src/audio/formats.cjs');
const { rendererAsset } = require('../src/security.cjs');
test('format detection uses codec/container, not the filename, and rejects unsupported variants', () => {
  const input = {
    streams: [
      {
        index: 0,
        codec_type: 'audio',
        codec_name: 'pcm_s16le',
        sample_rate: '44100',
        channels: 2,
      },
    ],
    format: {
      format_name: 'wav',
      duration: '2',
      tags: { TITLE: 'Actual title' },
    },
  };
  const data = metadataFromProbe(input, 'wrong.flac');
  assert.equal(data.title, 'Actual title');
  assert.equal(data.container, 'wav');
  assert.equal(nativeMime(data), 'audio/wav');
  assert.ok(acceptsFile('test.WMA'));
  assert.ok(!acceptsFile('test.ape'));
  input.streams[0].codec_name = 'wmapro';
  assert.throws(() => metadataFromProbe(input, 'test.wma'), /Unsupported/);
  assert.throws(
    () => metadataFromProbe({ streams: [] }, 'bad.wav'),
    /No readable/,
  );
});
test('float WAV streaming parser accepts fragmented headers and stereo sample boundaries', () => {
  const wav = Buffer.alloc(44 + 32);
  wav.write('RIFF');
  wav.writeUInt32LE(0xffffffff, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(3, 20);
  wav.writeUInt16LE(2, 22);
  wav.write('data', 36);
  wav.writeUInt32LE(0xffffffff, 40);
  for (let i = 0; i < 8; i++) wav.writeFloatLE(i / 8, 44 + i * 4);
  const values = [];
  const parser = new FloatWavStream((data) => values.push(...data));
  for (let i = 0; i < wav.length; i += 3) parser.write(wav.subarray(i, i + 3));
  assert.deepEqual(values, [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]);
  assert.throws(
    () => new FloatWavStream(() => {}).write(Buffer.alloc(20)),
    /header/,
  );
});
test('worklet consumes bounded PCM, freezes on pause, signals underruns/end and exits cleanly', () => {
  let Processor;
  const messages = [];
  const sandbox = {
    AudioWorkletProcessor: class {
      port = { postMessage: (data) => messages.push(data) };
    },
    registerProcessor: (_name, klass) => {
      Processor = klass;
    },
    sampleRate: 48000,
    Float32Array,
    Int32Array,
    Atomics,
    Number,
    Math,
  };
  vm.runInNewContext(
    fs.readFileSync('src/audio/pcm-worklet.js', 'utf8'),
    sandbox,
  );
  const node = new Processor();
  const buffer = new SharedArrayBuffer(32 + 16 * 2 * 4);
  const control = new Int32Array(buffer, 0, 8);
  const samples = new Float32Array(buffer, 32);
  samples.fill(0.5);
  samples[0] = 1.5;
  samples[1] = NaN;
  Atomics.store(control, 2, 16);
  const message = (data) => node.port.onmessage({ data });
  const output = () => [new Float32Array(8), new Float32Array(8)];
  message({
    type: 'source',
    mode: 'pcm',
    buffer,
    positionFrames: 100,
    epoch: 3,
  });
  let out = output();
  node.process([], [out]);
  assert.equal(control[2], 16);
  message({ type: 'play', value: true });
  node.process([], [out]);
  assert.equal(control[2], 8);
  assert.equal(node.frames, 108);
  assert.ok(
    messages.some((m) => m.type === 'playing' && m.epoch === 3),
    'prefilled PCM starts playing without a prior underrun',
  );
  assert.ok(!messages.some((m) => m.type === 'waiting'));
  assert.equal(out[0][0], 1.5);
  assert.equal(out[1][0], 0);
  message({ type: 'play', value: false });
  node.process([], [output()]);
  assert.equal(node.frames, 108);
  message({ type: 'play', value: true });
  node.process([], [output()]);
  node.process([], [output()]);
  assert.ok(messages.some((m) => m.type === 'waiting'));
  Atomics.store(control, 5, 1);
  node.process([], [output()]);
  assert.ok(messages.some((m) => m.type === 'ended' && m.frames === 116));
  assert.equal(
    messages.filter((m) => m.type === 'playing').length,
    1,
    'EOF does not announce another playing transition',
  );
  message({ type: 'close' });
  assert.equal(node.process([], [output()]), false);
});
test('packaged application protocol confines reads to renderer assets', () => {
  assert.equal(
    rendererAsset('/tmp/app', 'wmp://app/main_window/index.html'),
    '/tmp/app/main_window/index.html',
  );
  assert.throws(() => rendererAsset('/tmp/app', 'wmp://other/index.html'));
  assert.throws(() => rendererAsset('/tmp/app', 'wmp://app/%2e%2e%2fsecret'));
  assert.throws(() => rendererAsset('/tmp/app', 'wmp://app/%00'));
});
test('trusted file-picker reader reports missing/unsupported/oversized files without aborting a batch', async () => {
  const os = require('node:os');
  const path = require('node:path');
  const { readSelectedAudio } = require('../src/audio/local-files.cjs');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-reader-'));
  const good = path.join(folder, 'valid.wav');
  const large = path.join(folder, 'large.wav');
  fs.writeFileSync(good, 'RIFF');
  fs.writeFileSync(large, '');
  fs.truncateSync(large, 201 * 1024 * 1024);
  try {
    const files = await readSelectedAudio([
      path.join(folder, 'missing.wma'),
      path.join(folder, 'unsupported.wv'),
      large,
      good,
    ]);
    assert.match(files[0].error, /ENOENT/);
    assert.match(files[1].error, /supported/);
    assert.match(files[2].error, /200 MB/);
    assert.equal(files[3].bytes.length, 4);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
test('decoder cancellation coalesces queued streams and marks in-flight work obsolete', async () => {
  const source = fs
    .readFileSync('src/audio/decoder/client.js', 'utf8')
    .replace("new URL('./worker.js', import.meta.url)", "'test-worker'");
  const workers = [];
  global.Worker = class {
    constructor() {
      workers.push(this);
    }
    postMessage(message) {
      this.last = message;
    }
    terminate() {
      this.closed = true;
    }
  };
  const { DecoderClient } = await import(
    'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
  );
  const client = new DecoderClient();
  const old = new SharedArrayBuffer(32 + 16);
  const promises = [client.request('stream', { buffer: old }).catch(() => {})];
  for (let i = 0; i < 100; i++)
    promises.push(
      client
        .request('stream', { buffer: new SharedArrayBuffer(48), position: i })
        .catch(() => {}),
    );
  assert.equal(Atomics.load(new Int32Array(old, 0, 8), 4), 1);
  assert.equal(client.queue.length, 1);
  assert.equal(client.queue[0].payload.position, 99);
  assert.equal(workers.length, 1);
  workers[0].onmessage({
    data: { id: workers[0].last.id, result: { cancelled: true } },
  });
  assert.equal(workers[0].last.position, 99);
  workers[0].onmessage({
    data: {
      id: workers[0].last.id,
      result: { cancelled: true },
      metrics: { calls: 128, heap: 1073741824 },
    },
  });
  assert.equal(client.worker, null);
  promises.push(client.request('probe', {}).catch(() => {}));
  assert.equal(workers.length, 2);
  // The threaded core's fixed 1 GiB heap must not recycle a healthy worker.
  workers[1].onmessage({
    data: {
      id: workers[1].last.id,
      result: {},
      metrics: { calls: 1, heap: 1073741824 },
    },
  });
  assert.equal(client.worker, workers[1]);
  const crash = client.request('probe', {});
  workers[1].onmessage({
    data: { id: workers[1].last.id, error: 'unreachable', crashed: true },
  });
  await assert.rejects(crash, /unreachable/);
  assert.equal(workers[1].closed, true);
  assert.equal(client.worker, null);
  client.destroy();
  await Promise.all(promises);
  assert.equal(workers[0].closed, true);
  delete global.Worker;
});
test('optional PCM tap delivers contiguous stereo blocks and applies message backpressure', () => {
  let Processor;
  const messages = [];
  vm.runInNewContext(fs.readFileSync('src/audio/pcm-worklet.js', 'utf8'), {
    AudioWorkletProcessor: class {
      port = { postMessage: (data) => messages.push(data) };
    },
    registerProcessor: (_n, klass) => {
      Processor = klass;
    },
    sampleRate: 48000,
    Float32Array,
    Int32Array,
    Atomics,
    Number,
    Math,
  });
  const node = new Processor();
  node.port.onmessage({ data: { type: 'tap', value: true } });
  const input = [
    [new Float32Array(128).fill(0.25), new Float32Array(128).fill(-0.25)],
  ];
  for (let i = 0; i < 16; i++)
    node.process(input, [[new Float32Array(128), new Float32Array(128)]]);
  const pcm = messages.filter((m) => m.type === 'pcm');
  assert.equal(pcm.length, 1);
  assert.equal(pcm[0].data.length, 4096);
  assert.equal(pcm[0].data[0], 0.25);
  assert.equal(pcm[0].data[1], -0.25);
  assert.equal(pcm[0].sampleRate, 48000);
  // Normal acknowledgment latency must preserve contiguous samples.
  for (let i = 0; i < 4; i++)
    node.process(input, [[new Float32Array(128), new Float32Array(128)]]);
  node.port.onmessage({ data: { type: 'tap-ack' } });
  for (let i = 0; i < 12; i++)
    node.process(input, [[new Float32Array(128), new Float32Array(128)]]);
  assert.equal(messages.filter((m) => m.type === 'pcm').length, 2);
  assert.equal(
    messages.filter((m) => m.type === 'pcm')[1].discontinuity,
    false,
  );
  for (let i = 0; i < 32; i++)
    node.process(input, [[new Float32Array(128), new Float32Array(128)]]);
  assert.equal(messages.filter((m) => m.type === 'pcm').length, 2);
  node.port.onmessage({ data: { type: 'tap-ack' } });
  for (let i = 0; i < 16; i++)
    node.process(input, [[new Float32Array(128), new Float32Array(128)]]);
  assert.equal(messages.filter((m) => m.type === 'pcm')[2].discontinuity, true);
  node.port.onmessage({ data: { type: 'tap-ack' } });
  for (let i = 0; i < 8; i++)
    node.process(input, [[new Float32Array(128), new Float32Array(128)]]);
  node.port.onmessage({ data: { type: 'tap', value: false } });
  for (let i = 0; i < 16; i++)
    node.process(input, [[new Float32Array(128), new Float32Array(128)]]);
  node.port.onmessage({ data: { type: 'tap', value: true } });
  const fresh = [
    [new Float32Array(128).fill(0.75), new Float32Array(128).fill(-0.75)],
  ];
  for (let i = 0; i < 16; i++)
    node.process(fresh, [[new Float32Array(128), new Float32Array(128)]]);
  const resumed = messages.filter((m) => m.type === 'pcm').at(-1);
  assert.equal(resumed.discontinuity, true);
  assert.ok(
    resumed.data.every((value, index) => value === (index % 2 ? -0.75 : 0.75)),
  );
});

test('worklet performs gapless PCM handoff inside one render quantum and cancels stale next sources', () => {
  let Processor;
  const messages = [];
  vm.runInNewContext(fs.readFileSync('src/audio/pcm-worklet.js', 'utf8'), {
    AudioWorkletProcessor: class {
      port = { postMessage: (data) => messages.push(data) };
    },
    registerProcessor: (_name, klass) => {
      Processor = klass;
    },
    sampleRate: 48000,
    Float32Array,
    Int32Array,
    Atomics,
    Number,
    Math,
  });
  const ring = (frames, value) => {
    const buffer = new SharedArrayBuffer(32 + 32 * 2 * 4);
    const control = new Int32Array(buffer, 0, 8);
    new Float32Array(buffer, 32).fill(value);
    Atomics.store(control, 2, frames);
    Atomics.store(control, 5, 1);
    return buffer;
  };
  const node = new Processor();
  const send = (data) => node.port.onmessage({ data });
  send({ type: 'source', mode: 'pcm', buffer: ring(3, 0.25), epoch: 1 });
  send({ type: 'next-source', value: { buffer: ring(20, 0.75), epoch: 2 } });
  send({ type: 'play', value: true });
  const output = [new Float32Array(8), new Float32Array(8)];
  node.process([], [output]);
  assert.deepEqual(
    [...output[0]],
    [0.25, 0.25, 0.25, 0.75, 0.75, 0.75, 0.75, 0.75],
  );
  assert.equal(node.frames, 5);
  assert.equal(node.epoch, 2);
  assert.equal(messages.filter((m) => m.type === 'transition').length, 1);
  assert.equal(messages.filter((m) => m.type === 'ended').length, 0);
  send({ type: 'source', mode: 'pcm', buffer: ring(2, 0.5), epoch: 3 });
  send({ type: 'next-source', value: { buffer: ring(20, 1), epoch: 4 } });
  send({ type: 'next-source', value: null });
  node.process([], [output]);
  assert.deepEqual([...output[0]], [0.5, 0.5, 0, 0, 0, 0, 0, 0]);
  assert.equal(node.epoch, 3);
  assert.equal(messages.filter((m) => m.type === 'ended').length, 1);
});
test('worklet wraps PCM loop frames inside render quanta, including single-frame loops, and keeps audio/taps continuous', () => {
  let Processor;
  const messages = [];
  vm.runInNewContext(fs.readFileSync('src/audio/pcm-worklet.js', 'utf8'), {
    AudioWorkletProcessor: class {
      port = { postMessage: (data) => messages.push(data) };
    },
    registerProcessor: (_, klass) => {
      Processor = klass;
    },
    sampleRate: 48000,
    Float32Array,
    Int32Array,
    Atomics,
    Number,
    Math,
  });
  const node = new Processor();
  const buffer = new SharedArrayBuffer(32 + 1024 * 8);
  const controls = new Int32Array(buffer, 0, 8);
  new Float32Array(buffer, 32).fill(0.25);
  controls[2] = 1024;
  node.port.onmessage({
    data: {
      type: 'source',
      mode: 'pcm',
      buffer,
      epoch: 2,
      positionFrames: 0,
      loop: { startFrame: 2, endFrameExclusive: 5, sampleRate: 48000 },
    },
  });
  node.port.onmessage({ data: { type: 'play', value: true } });
  const output = [new Float32Array(128), new Float32Array(128)];
  node.process([], [output]);
  assert.equal(node.frames, 2 + ((128 - 5) % 3));
  assert.ok(output.every((c) => c.every((x) => x === 0.25)));
  assert.equal(
    messages.filter((m) => m.type === 'loopcycle').length,
    1,
    'cycle messages are batched per quantum',
  );
  assert.equal(messages.find((m) => m.type === 'loopcycle').cycles, 42);
  assert.equal(messages.filter((m) => m.type === 'ended').length, 0);
  node.port.onmessage({ data: { type: 'play', value: false } });
  const frames = node.frames;
  node.process([], [output]);
  assert.equal(node.frames, frames);
  assert.ok(output[0].every((x) => x === 0));
  node.port.onmessage({
    data: {
      type: 'source',
      mode: 'pcm',
      buffer,
      epoch: 3,
      positionFrames: 1,
      loop: { startFrame: 1, endFrameExclusive: 2, sampleRate: 48000 },
    },
  });
  node.port.onmessage({ data: { type: 'play', value: true } });
  node.process([], [output]);
  assert.equal(node.frames, 1);
  assert.equal(messages.at(-1).cycles, 128);
  node.port.onmessage({
    data: { type: 'source', mode: 'pcm', buffer, epoch: 4, positionFrames: 10 },
  });
  node.process([], [output]);
  assert.equal(node.frames, 138, 'a replacement source drops stale loop state');
});

test('worklet represents sub-device-frame source loops without stalling at rounded endpoints', () => {
  let Processor;
  vm.runInNewContext(fs.readFileSync('src/audio/pcm-worklet.js', 'utf8'), {
    AudioWorkletProcessor: class {
      port = { postMessage() {} };
    },
    registerProcessor: (_, klass) => {
      Processor = klass;
    },
    sampleRate: 48000,
    Float32Array,
    Int32Array,
    Atomics,
    Number,
    Math,
  });
  const node = new Processor();
  const buffer = new SharedArrayBuffer(32 + 1024 * 8);
  new Float32Array(buffer, 32).fill(0.25);
  new Int32Array(buffer, 0, 8)[2] = 1024;
  node.port.onmessage({
    data: {
      type: 'source',
      mode: 'pcm',
      buffer,
      epoch: 1,
      positionFrames: 1,
      loop: { startFrame: 1, endFrameExclusive: 2, sampleRate: 96000 },
    },
  });
  node.port.onmessage({ data: { type: 'play', value: true } });
  const out = [new Float32Array(128), new Float32Array(128)];
  node.process([], [out]);
  assert.ok(out[0].every((x) => x === 0.25));
  assert.equal(node.frames, 1);
  node.port.onmessage({
    data: {
      type: 'source',
      mode: 'pcm',
      buffer,
      epoch: 2,
      positionFrames: 48000,
      loop: { startFrame: 0, endFrameExclusive: 44100, sampleRate: 44100 },
    },
  });
  node.process([], [out]);
  assert.equal(node.frames, 128);
});
