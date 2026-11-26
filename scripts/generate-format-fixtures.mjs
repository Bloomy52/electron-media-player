// Test-only use of the supplied WASM core. No native FFmpeg or production transcoding.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
const testMusic = createRequire(import.meta.url)('./test-music.cjs');
const source = process.argv[2]
  ? path.resolve(process.argv[2])
  : (await testMusic.loopWav()).file;
const output =
  process.argv[3] ||
  fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-format-fixtures-'));
fs.mkdirSync(output, { recursive: true });
globalThis.self = { location: { href: 'file:///fixture-worker.js' } };
const { default: create } = await import(
  `data:text/javascript;base64,${fs.readFileSync('vendor/ffmpeg/ffmpeg-core.js').toString('base64')}`
);
const core = await create({
  wasmBinary: fs.readFileSync('vendor/ffmpeg/ffmpeg-core.wasm'),
});
let logs = [];
core.setLogger(({ message }) => {
  logs.push(message);
  if (logs.length > 30) logs.shift();
});
core.FS.writeFile('/source', fs.readFileSync(source));
const definitions = [
  ['music.mp3', 'libmp3lame', 'mp3'],
  ['music.flac', 'flac', 'flac'],
  ['music.ogg', 'libvorbis', 'ogg'],
  ['music.oga', 'libvorbis', 'ogg'],
  ['music.opus', 'libopus', 'opus'],
  ['music.aac', 'aac', 'adts'],
  ['wma2.asf', 'wmav2', 'asf'],
  ['large.wav', 'pcm_s24le', 'wav', ['-ac', '2', '-ar', '96000'], '180'],
  ['mono.wav', 'pcm_s24le', 'wav', ['-ac', '1']],
  [
    'high-resolution.flac',
    'flac',
    'flac',
    ['-ar', '96000', '-sample_fmt', 's32'],
  ],
  ['long.wma', 'wmav2', 'asf', ['-ac', '1', '-ar', '32000'], '1200'],
];
for (const [name, codec, format, extra = [], seconds = '12'] of definitions) {
  core.reset();
  logs = [];
  const code = core.exec(
    '-v',
    'error',
    ...(Number(seconds) > 12 ? ['-stream_loop', '30'] : ['-ss', '20']),
    '-i',
    '/source',
    '-t',
    seconds,
    '-map',
    '0:a:0',
    '-vn',
    '-c:a',
    codec,
    ...extra,
    '-f',
    format,
    '/out',
  );
  if (code !== 0) throw new Error(`${name}: ${logs.join('\n')}`);
  fs.writeFileSync(path.join(output, name), core.FS.readFile('/out'));
  core.FS.unlink('/out');
}
fs.writeFileSync(path.join(output, 'invalid.wma'), 'Not an audio file');
console.log(output);
