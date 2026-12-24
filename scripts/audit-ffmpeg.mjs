// Read-only inspection of the supplied core; no Audio Lab repository access.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { loadCore } from './ffmpeg-core.mjs';
const manifest = JSON.parse(
  fs.readFileSync('vendor/ffmpeg/manifest.json', 'utf8'),
);
const expected = {
  'ffmpeg-core.js': manifest.files['ffmpeg-core.js'],
  'ffmpeg-core.wasm': manifest.files['ffmpeg-core.wasm'],
  'ffmpeg-core.node.mjs': manifest.testFiles['ffmpeg-core.node.js'],
};
const hashes = {};
for (const [name, hash] of Object.entries(expected)) {
  hashes[name] = crypto
    .createHash('sha256')
    .update(fs.readFileSync(`vendor/ffmpeg/${name}`))
    .digest('hex');
  if (hashes[name] !== hash)
    throw new Error(`${name} does not match vendor/ffmpeg/manifest.json`);
}
const core = await loadCore();
let logs = [];
core.setLogger(({ message }) => logs.push(message));
const result = {
  hashes,
  commands: {},
};
for (const option of [
  '-version',
  '-buildconf',
  '-decoders',
  '-demuxers',
  '-protocols',
  '-L',
]) {
  logs = [];
  core.reset();
  core.exec(option);
  result.commands[option] = logs.join('\n');
}
const version = manifest.ffmpegTag.replace(/^n/, '');
if (!result.commands['-version'].includes(`ffmpeg version ${version} `))
  throw new Error(`Core does not report FFmpeg ${version}`);
if (
  !result.commands['-buildconf'].includes('--disable-gpl') ||
  !result.commands['-buildconf'].includes('--disable-network')
)
  throw new Error('Unexpected core configuration');
if (!result.commands['-L'].includes('Lesser General Public'))
  throw new Error('Unexpected core license');
fs.writeFileSync(
  process.argv[2] || '/private/tmp/wmp-ffmpeg-audit.json',
  JSON.stringify(result, null, 2),
);
console.log(
  `Verified FFmpeg ${version}, LGPL core. SHA-256 ${hashes['ffmpeg-core.wasm']}`,
);
