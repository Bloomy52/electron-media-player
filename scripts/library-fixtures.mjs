// Test-only fixture/database preparation. Never use an existing personal profile.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { LibraryStore } = require('../src/library/store.cjs');
const testMusic = require('./test-music.cjs');
const { file: sourceWav } = await testMusic.loopWav();
// Every clip starts 20 seconds in and lasts 3 seconds.
const MINIMUM_SECONDS = 23;
const sourceSeconds = await testMusic.duration(sourceWav);
if (sourceSeconds < MINIMUM_SECONDS)
  throw new Error(
    `The library fixtures need a looping WAV at least ${MINIMUM_SECONDS} seconds long; ${sourceWav} is ${sourceSeconds.toFixed(1)} seconds.`,
  );
const artworkM4a = await testMusic.m4a();
const root =
  process.argv[2] ||
  fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-m10-fixtures-'));
const music = path.join(root, 'music');
const profile = path.join(root, 'profile');
fs.mkdirSync(path.join(music, 'nested'), { recursive: true });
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
  if (logs.length > 15) logs.shift();
});
core.FS.writeFile('/source', fs.readFileSync(sourceWav));
const formats = [
  ['song.wav', 'pcm_s16le', 'wav'],
  ['song.wma', 'wmav2', 'asf'],
  ['song.mp3', 'libmp3lame', 'mp3'],
  ['song.flac', 'flac', 'flac'],
  ['song.ogg', 'libvorbis', 'ogg'],
  ['song.aac', 'aac', 'adts'],
  ['song.m4a', 'alac', 'ipod'],
  ['song.aiff', 'pcm_s16be', 'aiff'],
  ['song.opus', 'libopus', 'opus'],
];
for (const [name, codec, format] of formats) {
  core.reset();
  logs = [];
  const result = core.exec(
    '-v',
    'error',
    '-ss',
    '20',
    '-i',
    '/source',
    '-t',
    '3',
    '-vn',
    '-metadata',
    'title=Indexed ' + name,
    '-metadata',
    'artist=Test Artist',
    '-metadata',
    'album=Test Album',
    '-metadata',
    'genre=Jazz',
    '-metadata',
    'track=2/9',
    '-c:a',
    codec,
    '-f',
    format,
    '/out',
  );
  if (result !== 0) throw new Error(`${name}: ${logs.join('\n')}`);
  fs.writeFileSync(path.join(music, name), core.FS.readFile('/out'));
  core.FS.unlink('/out');
}
fs.copyFileSync(
  path.join(music, 'song.wav'),
  path.join(music, 'nested', 'duplicate.wav'),
);
fs.copyFileSync(sourceWav, path.join(music, 'long.wav'));
// Always 14 tracks: the library checks count on it.
fs.copyFileSync(artworkM4a, path.join(music, 'cover-0.m4a'));
fs.copyFileSync(path.join(music, 'song.m4a'), path.join(music, 'cover-1.m4a'));
fs.writeFileSync(path.join(music, 'corrupt.wma'), 'Not valid audio');
const store = await new LibraryStore(
  path.join(profile, 'music-library'),
).open();
store.data.roots = [music];
await store.save();
fs.writeFileSync(
  path.join(root, 'fixture-info.json'),
  JSON.stringify({ root, music, profile }),
);
console.log(JSON.stringify({ root, music, profile }));
