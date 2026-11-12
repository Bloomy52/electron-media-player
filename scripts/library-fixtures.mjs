// Test-only fixture/database preparation. Never use an existing personal profile.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { LibraryStore } = require('../src/library/store.cjs');
const root =
  process.argv[2] || fs.mkdtempSync('/private/tmp/wmp-m10-fixtures-');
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
core.FS.writeFile('/source', fs.readFileSync('test_music/Electrodrome.wav'));
const formats = [
  ['song.wav', 'pcm_s16le', 'wav'],
  ['song.wma', 'wmav2', 'asf'],
  ['song.mp3', 'libmp3lame', 'mp3'],
  ['song.flac', 'flac', 'flac'],
  ['song.ogg', 'libvorbis', 'ogg'],
  ['song.aac', 'aac', 'adts'],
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
fs.copyFileSync('test_music/Electrodrome.wav', path.join(music, 'long.wav'));
const covers = fs
  .readdirSync('test_music')
  .filter((name) => name.endsWith('.m4a'));
for (let i = 0; i < covers.length; i++)
  fs.copyFileSync(
    path.join('test_music', covers[i]),
    path.join(music, `cover-${i}.m4a`),
  );
fs.writeFileSync(path.join(music, 'corrupt.wma'), 'Not valid audio');
fs.copyFileSync(
  'test_music/34 - Haruko Torii, Takuhiro Honda - Staff Credits.m4a',
  path.join(music, 'song.m4a'),
);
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
