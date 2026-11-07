export class AudioEngine {
  constructor(onChange, onError, onEnded) {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.onError = onError;
    for (const event of [
      'play',
      'pause',
      'timeupdate',
      'loadedmetadata',
      'durationchange',
      'volumechange',
      'emptied',
    ])
      this.audio.addEventListener(event, onChange);
    this.audio.addEventListener('error', () =>
      onError(
        'This track could not be decoded. Choose a valid MP3 or WAV file.',
      ),
    );
    this.audio.addEventListener('ended', onEnded);
  }
  async play() {
    if (this.destroyed || !this.audio.src) return;
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.analyser = this.context.createAnalyser();
        this.analyser.fftSize = 2048;
        this.source = this.context.createMediaElementSource(this.audio);
        this.source.connect(this.analyser);
        this.analyser.connect(this.context.destination);
      }
      await this.context.resume();
      await this.audio.play();
    } catch (error) {
      if (error.name !== 'AbortError')
        this.onError(`Playback failed: ${error.message}`);
    }
  }
  load(track, autoplay = true) {
    this.audio.pause();
    this.audio.src = track.url;
    this.audio.load();
    if (autoplay) void this.play();
  }
  pause() {
    this.audio.pause();
  }
  stop() {
    this.pause();
    this.seek(0);
  }
  seek(time) {
    if (Number.isFinite(this.audio.duration))
      this.audio.currentTime = Math.max(0, Math.min(time, this.audio.duration));
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.source?.disconnect();
    this.analyser?.disconnect();
    if (this.context && this.context.state !== 'closed')
      void this.context
        .close()
        .catch((error) =>
          this.onError(`Audio cleanup failed: ${error.message}`),
        );
  }
}
