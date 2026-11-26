// Finds the local music the integration scripts run on. No music is bundled with the
// repo: put songs from your own library in test_music/ (git-ignored), or point the
// WMP_TEST_* variables at specific files. Nothing here depends on particular file names.
const fs = require('node:fs');
const path = require('node:path');
const { readLoopMetadata } = require('../src/audio/loop-metadata.cjs');

const AUDIO = /\.(wav|wma|aiff?|m4a|flac|mp3|ogg|oga|aac|opus|asf)$/i;

function musicDir() {
  return path.resolve(process.env.WMP_TEST_MUSIC_DIR || 'test_music');
}

function listMusic(dir = musicDir()) {
  if (!fs.existsSync(dir))
    throw new Error(
      `No test music folder at ${dir}. Copy a few songs from your own library into test_music/ or set WMP_TEST_MUSIC_DIR.`,
    );
  return fs
    .readdirSync(dir)
    .filter((name) => AUDIO.test(name) && !name.startsWith('invalid'))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => path.join(dir, name));
}

function fromEnv(variable) {
  const value = process.env[variable];
  if (!value) return undefined;
  const file = path.resolve(value);
  if (!fs.existsSync(file))
    throw new Error(`${variable} points at a missing file: ${file}`);
  return file;
}

function missing(description, variable) {
  return new Error(
    `No ${description} found in ${musicDir()}. Add one from your library or set ${variable}.`,
  );
}

function byExtension(extension, variable, description) {
  const file =
    fromEnv(variable) ||
    listMusic().find((name) => name.toLowerCase().endsWith(extension));
  if (!file) throw missing(description, variable);
  return file;
}

async function readLoop(file) {
  const { loop } = await readLoopMetadata(await fs.openAsBlob(file));
  return loop;
}

// Reads a file's format and streams with ffprobe from the supplied WASM core, so
// scripts can check durations and artwork instead of assuming them.
let core;
async function probe(file) {
  if (!core) {
    globalThis.self ??= { location: { href: 'file:///fixture-worker.js' } };
    const root = path.join(__dirname, '..', 'vendor', 'ffmpeg');
    const { default: create } = await import(
      `data:text/javascript;base64,${fs.readFileSync(path.join(root, 'ffmpeg-core.js')).toString('base64')}`
    );
    core = await create({
      wasmBinary: fs.readFileSync(path.join(root, 'ffmpeg-core.wasm')),
    });
  }
  core.reset();
  core.FS.writeFile('/probe-input', fs.readFileSync(file));
  try {
    // This build's ffprobe returns -1 even on success, so check its output instead.
    core.ffprobe(
      '-v',
      'error',
      '-show_format',
      '-show_streams',
      '-of',
      'json',
      '-o',
      '/probe.json',
      '/probe-input',
    );
    if (!core.FS.analyzePath('/probe.json').exists)
      throw new Error(`ffprobe could not read ${file}`);
    return JSON.parse(core.FS.readFile('/probe.json', { encoding: 'utf8' }));
  } finally {
    core.FS.unlink('/probe-input');
    if (core.FS.analyzePath('/probe.json').exists)
      core.FS.unlink('/probe.json');
  }
}

async function duration(file) {
  const seconds = Number((await probe(file)).format?.duration);
  if (!Number.isFinite(seconds) || seconds <= 0)
    throw new Error(`Cannot read the duration of ${file}`);
  return seconds;
}

async function hasArtwork(file) {
  return (await probe(file)).streams.some(
    (stream) =>
      stream.disposition?.attached_pic &&
      ['mjpeg', 'png'].includes(stream.codec_name),
  );
}

// A WAV with a valid embedded smpl loop. Most scripts use it as their main song.
async function loopWav() {
  const override = fromEnv('WMP_TEST_WAV');
  const candidates = override
    ? [override]
    : listMusic().filter((name) => name.toLowerCase().endsWith('.wav'));
  for (const file of candidates) {
    const loop = await readLoop(file);
    if (loop?.source === 'wav-smpl')
      return { file, name: path.basename(file), loop };
  }
  if (override)
    throw new Error(
      `WMP_TEST_WAV has no valid embedded smpl loop: ${override}`,
    );
  throw missing('WAV with an embedded loop (smpl chunk)', 'WMP_TEST_WAV');
}

// A WMA, which always goes through the WASM decoder.
function wma() {
  return byExtension('.wma', 'WMP_TEST_WMA', 'WMA file');
}

// An M4A with embedded album art, for the artwork checks.
async function m4a() {
  const override = fromEnv('WMP_TEST_M4A');
  const candidates = override
    ? [override]
    : listMusic().filter((name) => name.toLowerCase().endsWith('.m4a'));
  for (const file of candidates) if (await hasArtwork(file)) return file;
  if (override)
    throw new Error(`WMP_TEST_M4A has no embedded album art: ${override}`);
  throw missing('M4A with embedded album art', 'WMP_TEST_M4A');
}

module.exports = { musicDir, listMusic, probe, duration, loopWav, wma, m4a };
