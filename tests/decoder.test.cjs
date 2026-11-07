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
  assert.equal(out[0][0], 0.5);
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
