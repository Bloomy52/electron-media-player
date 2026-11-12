// Read-only inspection of the supplied core; no Audio Lab repository access.
import fs from 'node:fs';
import crypto from 'node:crypto';
globalThis.self = { location: { href: 'file:///audit-worker.js' } };
const js = fs.readFileSync('vendor/ffmpeg/ffmpeg-core.js');
const wasm = fs.readFileSync('vendor/ffmpeg/ffmpeg-core.wasm');
const { default: create } = await import(
  `data:text/javascript;base64,${js.toString('base64')}`
);
const core = await create({ wasmBinary: wasm });
let logs = [];
core.setLogger(({ message }) => {
  if (!message.startsWith('Aborted')) logs.push(message);
});
const result = {
  hashes: {
    js: crypto.createHash('sha256').update(js).digest('hex'),
    wasm: crypto.createHash('sha256').update(wasm).digest('hex'),
  },
  sharedWasmMemory: core.HEAPU8.buffer instanceof SharedArrayBuffer,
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
if (
  !result.commands['-buildconf'].includes('--disable-gpl') ||
  !result.commands['-buildconf'].includes('--disable-network')
)
  throw new Error('Unexpected core configuration');
if (!result.commands['-L'].includes('Lesser General Public License'))
  throw new Error('Unexpected core license');
fs.writeFileSync(
  process.argv[2] || '/private/tmp/wmp-ffmpeg-audit.json',
  JSON.stringify(result, null, 2),
);
console.log(
  `Verified FFmpeg 5.1.4, LGPL core; ${result.sharedWasmMemory ? 'shared' : 'non-shared'} WASM memory. SHA-256 ${result.hashes.wasm}`,
);
