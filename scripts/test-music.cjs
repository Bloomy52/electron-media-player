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

// An M4A, ideally one with tags and embedded album art.
function m4a() {
  return byExtension('.m4a', 'WMP_TEST_M4A', 'M4A file');
}

function m4aFiles() {
  return listMusic().filter((name) => name.toLowerCase().endsWith('.m4a'));
}

module.exports = { musicDir, listMusic, loopWav, wma, m4a, m4aFiles };
