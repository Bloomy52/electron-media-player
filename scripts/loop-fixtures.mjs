// Test-only fixtures encoded from ignored local music with the unchanged supplied core.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { wav, aiff } = require('../tests/loop-fixtures.cjs');
const testMusic = require('./test-music.cjs');
const folder = path.resolve(
  process.argv[2] || '/private/tmp/wmp-loop-fixtures',
);
fs.mkdirSync(folder, { recursive: true });
globalThis.self = { location: { href: 'file:///loop-fixtures.js' } };
const { default: create } = await import(
  `data:text/javascript;base64,${fs.readFileSync('vendor/ffmpeg/ffmpeg-core.js').toString('base64')}`
);
const core = await create({
  wasmBinary: fs.readFileSync('vendor/ffmpeg/ffmpeg-core.wasm'),
});
const logs = [];
core.setLogger(({ message }) => logs.push(message));
core.FS.writeFile('/input', fs.readFileSync((await testMusic.loopWav()).file));
for (const [name, codec, format, rate] of [
  ['loop.wav', 'pcm_s16le', 'wav', 44100],
  ['loop.aiff', 'pcm_s16be', 'aiff', 44100],
  ['loop.flac', 'flac', 'flac', 44100],
  ['loop.ogg', 'libvorbis', 'ogg', 44100],
  ['loop.opus', 'libopus', 'opus', 48000],
]) {
  core.reset();
  logs.length = 0;
  const code = core.exec(
    '-v',
    'error',
    '-ss',
    '20',
    '-i',
    '/input',
    '-t',
    '5',
    '-map',
    '0:a:0',
    '-vn',
    '-ar',
    String(rate),
    '-ac',
    '2',
    '-c:a',
    codec,
    '-metadata',
    `LOOPSTART=${rate}`,
    '-metadata',
    `LOOPEND=${rate * 3}`,
    '-f',
    format,
    '/out',
  );
  if (code !== 0) throw new Error(logs.join('\n'));
  let b = Buffer.from(core.FS.readFile('/out'));
  if (format === 'wav') {
    const template = wav();
    const smpl = template.subarray(template.length - 68);
    b = Buffer.concat([b, smpl]);
    b.writeUInt32LE(b.length - 8, 4);
  }
  if (format === 'aiff') {
    const template = aiff();
    // MARK and INST follow COMM in the generated fixture.
    const markers = template.subarray(38, 92);
    b = Buffer.concat([b, markers]);
    b.writeUInt32BE(b.length - 8, 4);
  }
  fs.writeFileSync(path.join(folder, name), b);
  core.FS.unlink('/out');
}
fs.writeFileSync(path.join(folder, 'plain.wav'), wav({ loops: false }));
fs.writeFileSync(
  path.join(folder, 'tiny.wav'),
  wav({ start: 44100, end: 44101 }),
);
fs.writeFileSync(
  path.join(folder, 'long-loop.wav'),
  wav({ frames: 44100 * 6, start: 44100, end: 44100 * 5 }),
);
fs.writeFileSync(
  path.join(folder, 'final.wav'),
  wav({ start: 0, end: 44100 * 4 }),
);
fs.writeFileSync(path.join(folder, 'invalid.wav'), wav({ end: 999999 }));
fs.writeFileSync(path.join(folder, 'corrupt.wav'), 'Corrupt audio');
console.log(folder);
