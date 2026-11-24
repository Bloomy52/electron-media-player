const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');

async function readSoundFont(file, validateOnly = false) {
  const handle = await fs.open(
    file,
    constants.O_RDONLY | constants.O_NONBLOCK | (constants.O_NOFOLLOW || 0),
  );
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size > 200 * 1024 * 1024)
      throw new Error('Choose an SF2 file smaller than 200 MB.');
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    if (
      bytesRead !== header.length ||
      header.toString('ascii', 0, 4) !== 'RIFF' ||
      header.toString('ascii', 8, 12) !== 'sfbk'
    )
      throw new Error('Invalid SF2 SoundFont.');
    if (validateOnly) return;
    const bytes = new Uint8Array(info.size);
    for (let offset = 0; offset < bytes.length; ) {
      const { bytesRead: count } = await handle.read(
        bytes,
        offset,
        bytes.length - offset,
        offset,
      );
      if (!count) throw new Error('SoundFont changed while opening it.');
      offset += count;
    }
    return bytes;
  } finally {
    await handle.close();
  }
}

// The MIDI path is obtained from the library, and the default from the native picker.
async function soundFontFor(midi, defaultBank) {
  const { dir, name } = path.parse(midi);
  const sidecar = path.join(dir, `${name}.sf2`);
  let canonical;
  try {
    canonical = await fs.realpath(sidecar);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    // Report a broken sidecar rather than silently substituting a different bank.
    const entry = await fs.lstat(sidecar).catch((failure) => {
      if (failure.code !== 'ENOENT') throw failure;
      return null;
    });
    if (entry) throw new Error(`${name}.sf2 is unavailable.`);
  }
  if (canonical) {
    if (path.relative(dir, canonical) !== path.basename(canonical))
      throw new Error('The matching SF2 must resolve inside the MIDI folder.');
    return readSoundFont(canonical);
  }
  if (!defaultBank)
    throw new Error(
      'Add a matching SF2 beside this MIDI or choose a default SoundFont from the File menu.',
    );
  return readSoundFont(defaultBank);
}

module.exports = { readSoundFont, soundFontFor };
