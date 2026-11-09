import { nativeMime } from '../audio/formats.cjs';
export class MusicLibrary {
  constructor(decoder, changed, report) {
    this.decoder = decoder;
    this.changed = changed;
    this.report = report;
    this.records = new Map();
    this.files = new Map();
    this.retainedURLs = new Set();
    this.pinned = () => [];
    this.activeURLs = () => [];
    this.covers = new Map();
    this.pending = new Set();
    this.loading = new Map();
    this.artLoading = new Map();
    this.playlists = [];
    this.roots = [];
    this.indexJobs = new Map();
    this.indexing = false;
    this.cancelled = false;
    this.removeProgress = window.musicLibrary.onProgress((data) => {
      this.upsert(data.tracks);
      this.report(`Scanning folders: ${data.found} files found…`);
      this.notify();
      this.startIndex();
    });
  }
  notify() {
    if (this.notifyTimer) return;
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null;
      if (!this.destroyed) this.changed();
    }, 150);
  }
  upsert(records) {
    for (const record of records) {
      let track = this.records.get(record.id);
      if (track) {
        if (track.modified !== record.modified) {
          this.invalidate(track.id);
          if (track.artworkURL) {
            URL.revokeObjectURL(track.artworkURL);
            track.artworkURL = null;
            this.covers.delete(track.id);
          }
        }
        Object.assign(track, record);
      } else {
        track = { ...record };
        this.records.set(record.id, track);
      }
      if (track.needsIndex && !track.missing) this.pending.add(track.id);
    }
  }
  async refresh() {
    const snapshot = await window.musicLibrary.snapshot();
    this.upsert(snapshot.tracks);
    this.playlists = snapshot.playlists;
    this.roots = snapshot.roots;
    this.notify();
    return snapshot;
  }
  async initialize() {
    const snapshot = await this.refresh();
    this.startIndex();
    return snapshot;
  }
  async add(files) {
    const result = files
      ? await window.musicLibrary.drop(files)
      : await window.musicLibrary.files();
    this.cancelled = false;
    this.upsert(result.tracks);
    this.notify();
    this.startIndex();
    if (result.errors.length) this.report(result.errors.join(' | '), true);
    return result.tracks.map((track) => this.records.get(track.id));
  }
  async scan(addFolder = false, force = false) {
    this.cancelled = false;
    this.report(
      force ? 'Rescanning folders and metadata…' : 'Refreshing music folders…',
    );
    const result = await window.musicLibrary.scan(addFolder, force);
    await this.refresh();
    this.startIndex();
    this.report(
      `${result.cancelled ? 'Scan cancelled' : 'Scan complete'}: ${result.found} files. ${result.errors?.slice(0, 3).join(' | ') || ''}`,
    );
    return result;
  }
  async cancel() {
    this.cancelled = true;
    this.pending.clear();
    this.decoder.fail(new DOMException('Indexing cancelled', 'AbortError'));
    await window.musicLibrary.cancel();
    this.report('Scan/indexing cancelled. Refresh to continue.');
  }
  async startIndex() {
    if (this.indexing || this.destroyed || this.cancelled) return;
    this.indexing = true;
    try {
      while (this.pending.size && !this.cancelled && !this.destroyed) {
        const id = this.pending.values().next().value;
        this.pending.delete(id);
        const track = this.records.get(id);
        if (!track || track.missing || !track.needsIndex) continue;
        try {
          await this.ensureIndexed(track);
        } catch (error) {
          if (this.cancelled || this.destroyed) break;
          if (error.message.includes('File changed;')) {
            this.pending.add(id);
            continue;
          }
          const result = await window.musicLibrary
            .index(id, { error: error.message }, null)
            .catch((failure) => {
              this.report(failure.message, true);
              return null;
            });
          if (result) this.upsert([result]);
          this.report(`${track.name}: ${error.message}`, true);
        }
        this.notify();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      if (!this.destroyed)
        await window.musicLibrary
          .checkpoint()
          .catch((error) => this.report(error.message, true));
      this.indexing = false;
      this.notify();
      if (this.pending.size && !this.cancelled && !this.destroyed)
        setTimeout(() => this.startIndex(), 0);
    }
  }
  async ensureIndexed(track, source, priority = false) {
    if (this.indexJobs.has(track.id)) return this.indexJobs.get(track.id);
    const job = (async () => {
      source ||= await window.musicLibrary.read(track.id);
      if (this.cancelled || this.destroyed)
        throw new DOMException('Indexing cancelled', 'AbortError');
      const file = new File([source.bytes], source.name);
      const { artwork, ...metadata } = await this.decoder.request(
        'probe',
        { file },
        priority,
      );
      if (this.cancelled || this.destroyed)
        throw new DOMException('Indexing cancelled', 'AbortError');
      const result = await window.musicLibrary.index(
        track.id,
        metadata,
        artwork,
        source.modified,
      );
      this.upsert([result]);
      if (artwork) this.cover(track, artwork);
      else if (track.artworkURL) {
        URL.revokeObjectURL(track.artworkURL);
        track.artworkURL = null;
        this.covers.delete(track.id);
      }
    })().finally(() => this.indexJobs.delete(track.id));
    this.indexJobs.set(track.id, job);
    return job;
  }
  cover(track, artwork) {
    if (track.artworkURL) URL.revokeObjectURL(track.artworkURL);
    track.artworkURL = URL.createObjectURL(
      new Blob([artwork.bytes], { type: artwork.mime }),
    );
    this.covers.delete(track.id);
    this.covers.set(track.id, track);
    while (this.covers.size > 200) {
      const [id, old] = this.covers.entries().next().value;
      this.covers.delete(id);
      URL.revokeObjectURL(old.artworkURL);
      old.artworkURL = null;
    }
    this.notify();
  }
  async artwork(track) {
    if (!track.artworkMime) return;
    if (track.artworkURL) {
      this.covers.delete(track.id);
      this.covers.set(track.id, track);
      return;
    }
    if (this.artLoading.has(track.id)) return this.artLoading.get(track.id);
    const job = window.musicLibrary
      .artwork(track.id)
      .then((art) => {
        if (art && !this.destroyed) this.cover(track, art);
      })
      .catch((error) => this.report(error.message, true))
      .finally(() => this.artLoading.delete(track.id));
    this.artLoading.set(track.id, job);
    return job;
  }
  async materialize(track) {
    if (!track) throw new Error('Select a track');
    if (track.missing)
      throw new Error('File is missing. Restore it and refresh the library.');
    if (this.files.has(track.id)) {
      const value = this.files.get(track.id);
      this.files.delete(track.id);
      this.files.set(track.id, value);
      return value;
    }
    if (this.loading.has(track.id)) return this.loading.get(track.id);
    const job = (async () => {
      const source = await window.musicLibrary.read(track.id);
      if (this.destroyed) throw new Error('Library closed');
      if (track.needsIndex) await this.ensureIndexed(track, source, true);
      if (track.error) throw new Error(track.error);
      const file = new File([source.bytes], source.name);
      const url = URL.createObjectURL(
        new Blob([file], {
          type: nativeMime(track).split(';')[0] || 'application/octet-stream',
        }),
      );
      const loaded = { ...track, file, url };
      this.files.set(track.id, loaded);
      while (this.files.size > 3) {
        const candidate = [...this.files.entries()].find(
          ([id]) => !this.pinned().includes(id),
        );
        if (!candidate) break;
        const [id, old] = candidate;
        this.files.delete(id);
        URL.revokeObjectURL(old.url);
      }
      await this.artwork(track);
      loaded.artworkURL = track.artworkURL;
      return loaded;
    })().finally(() => this.loading.delete(track.id));
    this.loading.set(track.id, job);
    return job;
  }
  invalidate(id) {
    const old = this.files.get(id);
    if (old) {
      if (this.activeURLs().includes(old.url)) this.retainedURLs.add(old.url);
      else URL.revokeObjectURL(old.url);
      this.files.delete(id);
    }
  }
  releaseUnused() {
    const active = this.activeURLs();
    for (const url of this.retainedURLs)
      if (!active.includes(url)) {
        URL.revokeObjectURL(url);
        this.retainedURLs.delete(url);
      }
  }
  destroy() {
    this.destroyed = true;
    this.removeProgress();
    clearTimeout(this.notifyTimer);
    for (const track of this.files.values()) URL.revokeObjectURL(track.url);
    for (const track of this.covers.values())
      URL.revokeObjectURL(track.artworkURL);
    for (const url of this.retainedURLs) URL.revokeObjectURL(url);
    this.retainedURLs.clear();
    this.files.clear();
    this.covers.clear();
  }
}
