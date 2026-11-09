const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const { acceptsFile } = require('../audio/formats.cjs');
const LIMIT = 200 * 1024 * 1024;
const text = (value) => (typeof value === 'string' ? value.slice(0, 2000) : '');
const idFor = (file) =>
  createHash('sha256')
    .update(
      process.platform === 'win32'
        ? path.resolve(file).toLowerCase()
        : path.resolve(file),
    )
    .digest('hex');
class LibraryStore {
  constructor(directory) {
    this.directory = directory;
    this.file = path.join(directory, 'library-v1.json');
    this.data = {
      version: 1,
      roots: [],
      tracks: [],
      playlists: [],
      queue: { ids: [], index: -1 },
      playback: { shuffle: false, repeat: 'off', equalizer: [] },
    };
  }
  async open() {
    await fs.mkdir(this.directory, { recursive: true });
    try {
      const data = JSON.parse(await fs.readFile(this.file, 'utf8'));
      if (
        data.version !== 1 ||
        !Array.isArray(data.tracks) ||
        !Array.isArray(data.roots) ||
        !Array.isArray(data.playlists) ||
        data.tracks.some(
          (track) =>
            !track ||
            typeof track.path !== 'string' ||
            !path.isAbsolute(track.path) ||
            track.id !== idFor(track.path),
        ) ||
        data.roots.some(
          (root) => typeof root !== 'string' || !path.isAbsolute(root),
        )
      )
        throw new Error('Invalid library database');
      this.data = { ...this.data, ...data };
    } catch (error) {
      if (error.code !== 'ENOENT')
        throw new Error(
          `Library could not be opened; existing database was preserved: ${error.message}`,
        );
    }
    this.byId = new Map(this.data.tracks.map((track) => [track.id, track]));
    return this;
  }
  save() {
    this.revision = (this.revision || 0) + 1;
    if (this.saving) return this.saving;
    this.saving = (async () => {
      let revision;
      do {
        await new Promise((resolve) => setTimeout(resolve, 25));
        revision = this.revision;
        const body = JSON.stringify(this.data);
        const temporary = `${this.file}.tmp`;
        await fs.writeFile(temporary, body, { mode: 0o600 });
        await fs.rename(temporary, this.file);
      } while (revision !== this.revision);
    })().finally(() => {
      this.saving = null;
    });
    return this.saving;
  }
  publicTrack(track) {
    const { path: file, ...record } = track;
    return { ...record, location: file };
  }
  snapshot() {
    this.duplicates();
    return {
      ...this.data,
      tracks: this.data.tracks.map((track) => this.publicTrack(track)),
    };
  }
  track(id) {
    if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id))
      throw new Error('Invalid library track ID');
    const track = this.byId.get(id);
    if (!track) throw new Error('Library track was not found');
    return track;
  }
  duplicates() {
    const first = new Map();
    for (const track of this.data.tracks) {
      track.duplicateOf = null;
      if (!track.hash || track.missing) continue;
      if (first.has(track.hash)) track.duplicateOf = first.get(track.hash);
      else first.set(track.hash, track.id);
    }
  }
  async register(file, force = false) {
    const absolute = await fs.realpath(file);
    const info = await fs.stat(absolute);
    if (!info.isFile() || !acceptsFile(absolute)) return null;
    if (info.size > LIMIT || info.size === 0)
      throw new Error('Audio files must contain data and be at most 200 MB');
    const id = idFor(absolute);
    let track = this.byId.get(id);
    if (!track) {
      track = {
        id,
        path: absolute,
        name: path.basename(absolute),
        title: path.basename(absolute, path.extname(absolute)),
        artist: '',
        album: '',
        genre: '',
        needsIndex: true,
      };
      this.data.tracks.push(track);
      this.byId.set(id, track);
    }
    if (
      force ||
      track.missing ||
      track.size !== info.size ||
      track.modified !== info.mtimeMs
    ) {
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(absolute)) {
        if (this.cancelled) throw new Error('Scan cancelled');
        hash.update(chunk);
      }
      track.hash = hash.digest('hex');
      track.size = info.size;
      track.modified = info.mtimeMs;
      track.needsIndex = true;
      track.error = '';
    }
    track.missing = false;
    return this.publicTrack(track);
  }
  async addFiles(files) {
    const records = [],
      errors = [];
    for (const file of files) {
      try {
        const track = await this.register(file);
        if (track) records.push(track);
      } catch (error) {
        errors.push(`${path.basename(file)}: ${error.message}`);
      }
    }
    this.duplicates();
    await this.save();
    return { tracks: records, errors };
  }
  async scan(roots, force, progress = () => {}) {
    if (this.scanning) throw new Error('A scan is already running');
    this.scanning = true;
    this.cancelled = false;
    let found = 0;
    const errors = [];
    let batch = [];
    const seen = new Set();
    const flush = () => {
      if (batch.length)
        progress({ found, tracks: batch, errors: errors.slice(-3) });
      batch = [];
    };
    const walk = async (directory) => {
      if (this.cancelled) return;
      let entries;
      try {
        entries = await fs.opendir(directory);
      } catch (error) {
        errors.push(`${directory}: ${error.message}`);
        return;
      }
      for await (const entry of entries) {
        if (this.cancelled) break;
        const file = path.join(directory, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) await walk(file);
        else if (entry.isFile() && acceptsFile(file)) {
          if (seen.has(idFor(file))) continue;
          seen.add(idFor(file));
          try {
            const track = await this.register(file, force);
            if (track) {
              found++;
              batch.push(track);
            }
          } catch (error) {
            if (!this.cancelled) errors.push(`${file}: ${error.message}`);
          }
          if (batch.length >= 20) {
            flush();
            await new Promise((resolve) => setImmediate(resolve));
          }
        }
      }
    };
    try {
      for (const root of roots) {
        try {
          await walk(await fs.realpath(root));
        } catch (error) {
          errors.push(`${root}: ${error.message}`);
        }
      }
      const knownTracks = this.data.tracks.slice();
      for (const track of knownTracks) {
        if (this.cancelled) break;
        if (seen.has(track.id)) continue;
        try {
          const record = await this.register(track.path, force);
          if (record) {
            seen.add(track.id);
            found++;
            batch.push(record);
          }
        } catch (error) {
          if (!['ENOENT', 'ENOTDIR'].includes(error.code) && !this.cancelled)
            errors.push(`${track.path}: ${error.message}`);
        }
        if (batch.length >= 20) {
          flush();
          await new Promise((resolve) => setImmediate(resolve));
        }
      }
      // A cancellation never marks unseen files missing. Check known files individually,
      // so unreadable directories do not silently delete catalog records.
      if (!this.cancelled)
        for (const track of this.data.tracks) {
          try {
            await fs.access(track.path);
            track.missing = false;
          } catch (error) {
            track.missing = ['ENOENT', 'ENOTDIR'].includes(error.code);
            track.error = error.message;
          }
        }
      flush();
      this.duplicates();
      await this.save();
      return { found, cancelled: this.cancelled, errors };
    } finally {
      this.scanning = false;
      this.cancelled = false;
    }
  }
  async read(id) {
    const track = this.track(id);
    try {
      if ((await fs.realpath(track.path)) !== track.path)
        throw new Error('File location changed; rescan the folder');
      const info = await fs.stat(track.path);
      if (!info.isFile() || info.size > LIMIT)
        throw new Error('Audio file is unavailable or exceeds 200 MB');
      return {
        name: track.name,
        bytes: new Uint8Array(await fs.readFile(track.path)),
      };
    } catch (error) {
      track.missing = ['ENOENT', 'ENOTDIR'].includes(error.code);
      track.error = error.message;
      await this.save();
      throw error;
    }
  }
  async index(id, metadata, artwork) {
    const track = this.track(id);
    if (!metadata || typeof metadata !== 'object')
      throw new Error('Invalid metadata');
    for (const key of [
      'title',
      'artist',
      'album',
      'genre',
      'codec',
      'container',
      'error',
      'metadataWarning',
    ])
      if (Object.hasOwn(metadata, key)) track[key] = text(metadata[key]);
    for (const key of [
      'duration',
      'sampleRate',
      'channels',
      'bitrate',
      'streamIndex',
    ])
      if (Number.isFinite(metadata[key]) && metadata[key] >= 0)
        track[key] = metadata[key];
    if (Object.hasOwn(metadata, 'trackNumber'))
      track.trackNumber = Math.max(0, parseInt(metadata.trackNumber, 10) || 0);
    track.needsIndex = false;
    if (
      artwork &&
      ['image/png', 'image/jpeg'].includes(artwork.mime) &&
      artwork.bytes instanceof Uint8Array &&
      artwork.bytes.length <= 2 * 1024 * 1024
    ) {
      await fs.mkdir(path.join(this.directory, 'artwork'), { recursive: true });
      await fs.writeFile(
        path.join(this.directory, 'artwork', id),
        artwork.bytes,
      );
      track.artworkMime = artwork.mime;
    } else track.artworkMime = null;
    await this.save();
    return this.publicTrack(track);
  }
  async artwork(id) {
    const track = this.track(id);
    if (!track.artworkMime) return null;
    try {
      return {
        mime: track.artworkMime,
        bytes: new Uint8Array(
          await fs.readFile(path.join(this.directory, 'artwork', id)),
        ),
      };
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }
  ids(ids) {
    if (
      !Array.isArray(ids) ||
      ids.length > 100000 ||
      ids.some((id) => typeof id !== 'string' || !this.byId.has(id))
    )
      throw new Error('Invalid playlist track IDs');
    return ids;
  }
  async saveQueue(queue) {
    if (
      !queue ||
      !Number.isInteger(queue.index) ||
      queue.index < -1 ||
      queue.index >= queue.ids?.length
    ) {
      if (!(queue?.index === -1 && queue?.ids?.length === 0))
        throw new Error('Invalid queue');
    }
    this.data.queue = { ids: [...this.ids(queue.ids)], index: queue.index };
    await this.save();
  }
  async savePlaylist(name, ids, id) {
    if (typeof name !== 'string' || !name.trim() || name.length > 100)
      throw new Error('Playlist name must contain 1–100 characters');
    const tracks = [...this.ids(ids)];
    const existing = id && this.data.playlists.find((item) => item.id === id);
    if (id && !existing) throw new Error('Playlist was not found');
    const playlist = {
      id: existing?.id || randomUUID(),
      name: name.trim(),
      ids: tracks,
    };
    if (existing) Object.assign(existing, playlist);
    else this.data.playlists.push(playlist);
    await this.save();
    return playlist;
  }
  async deletePlaylist(id) {
    if (
      typeof id !== 'string' ||
      !this.data.playlists.some((item) => item.id === id)
    )
      throw new Error('Playlist was not found');
    this.data.playlists = this.data.playlists.filter((item) => item.id !== id);
    await this.save();
  }
  async playback(settings) {
    if (
      !settings ||
      typeof settings.shuffle !== 'boolean' ||
      !['off', 'one', 'all'].includes(settings.repeat) ||
      !Array.isArray(settings.equalizer) ||
      settings.equalizer.length !== 10 ||
      settings.equalizer.some(
        (value) => !Number.isFinite(value) || value < -12 || value > 12,
      )
    )
      throw new Error('Invalid playback settings');
    this.data.playback = {
      shuffle: settings.shuffle,
      repeat: settings.repeat,
      equalizer: settings.equalizer,
    };
    await this.save();
  }
}
module.exports = { LibraryStore, idFor, LIMIT };
