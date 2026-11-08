const { readFile, stat } = require('node:fs/promises');
const path = require('node:path');
const { acceptsFile } = require('./formats.cjs');
// Called only with paths returned by Electron's trusted native file picker.
async function readSelectedAudio(paths) {
  const files = [];
  for (const filePath of paths) {
    const name = path.basename(filePath);
    try {
      if (!acceptsFile(name)) throw new Error('Choose a supported audio file.');
      const info = await stat(filePath);
      if (!info.isFile())
        throw new Error('Choose an audio file, not a folder.');
      if (info.size > 200 * 1024 * 1024)
        throw new Error('Files must be smaller than 200 MB.');
      files.push({ name, bytes: new Uint8Array(await readFile(filePath)) });
    } catch (error) {
      files.push({ name, error: error.message });
    }
  }
  return files;
}
module.exports = { readSelectedAudio };
