import { DecoderClient } from './decoder/client';
import { connectEqualizer, equalizerValues } from './equalizer.cjs';
import { nativeMime } from './formats.cjs';

export class AudioEngine extends EventTarget {
  constructor(onChange, onError, onEnded) {
    super();
    this.element = new Audio();
    this.element.preload = 'metadata';
    this.audio = this;
    this.decoder = new DecoderClient();
    this.loopDecoder = new DecoderClient();
    this.loopMode = 'off';
    this.loopMetadata = null;
    this.loopWarnings = [];

    this.onError = onError;
    this.epoch = 0;
    this.serial = 0;
    this.retiredNext = new Map();
    this._volume = 0.75;
    this._muted = false;
    this._paused = true;
    this._duration = NaN;
    this._position = 0;
    this.ended = false;
    this.backend = 'none';
    this.subscribers = new Set();
    this.bufferedFrames = 0;
    this.src = '';
    this.equalizerValues = equalizerValues();
    for (const name of [
      'play',
      'pause',
      'timeupdate',
      'loadedmetadata',
      'durationchange',
      'volumechange',
      'emptied',
      'waiting',
      'playing',
      'seeked',
    ])
      this.addEventListener(name, onChange);
    this.addEventListener('ended', onEnded);
    for (const name of [
      'play',
      'pause',
      'timeupdate',
      'loadedmetadata',
      'durationchange',
      'waiting',
      'playing',
      'seeked',
      'ended',
    ])
      this.element.addEventListener(name, () => {
        if (this.backend !== 'native') return;
        if (name === 'play') this._paused = false;
        if (name === 'pause') this._paused = true;
        if (
          (name === 'timeupdate' || name === 'ended') &&
          this.checkNativeLoop(name === 'ended')
        )
          return;
        if (name === 'ended') {
          if (this.ended) return;
          this.ended = true;
          this._paused = true;
        }
        this.emit(name);
      });
    this.element.addEventListener('error', () => {
      if (this.backend === 'native') void this.fallback(this.epoch);
    });
  }
  emit(name) {
    this.dispatchEvent(new Event(name));
  }
  get paused() {
    return this._paused;
  }
  get duration() {
    return this.backend === 'native' && Number.isFinite(this.element.duration)
      ? this.element.duration
      : this._duration;
  }
  get currentTime() {
    return this.backend === 'native'
      ? this.element.currentTime
      : this._position;
  }
  set currentTime(value) {
    this.seek(value);
  }
  get volume() {
    return this._volume;
  }
  set volume(value) {
    if (!Number.isFinite(value)) return;
    this._volume = Math.min(1, Math.max(0, value));
    this.applyGain();
    this.emit('volumechange');
  }
  get muted() {
    return this._muted;
  }
  set muted(value) {
    this._muted = !!value;
    this.applyGain();
    this.emit('volumechange');
  }
  applyGain() {
    if (this.gain) this.gain.gain.value = this._muted ? 0 : this._volume;
  }
  async ensureGraph() {
    if (!this.graphPromise)
      this.graphPromise = (async () => {
        this.context = new AudioContext();
        this.analyser = this.context.createAnalyser();
        this.analyser.fftSize = 2048;
        this.gain = this.context.createGain();
        this.applyGain();
        this.equalizer = connectEqualizer(
          this.context,
          this.gain,
          this.analyser,
          this.equalizerValues,
        );
        this.analyser.connect(this.context.destination);
        await this.context.audioWorklet.addModule(
          new URL('./pcm-worklet.js', import.meta.url),
        );
        if (this.destroyed) return;
        this.output = new AudioWorkletNode(this.context, 'wmp-pcm-output', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        this.output.port.postMessage({
          type: 'source',
          mode: 'native',
          epoch: this.epoch,
        });
        this.output.connect(this.gain);
        this.source = this.context.createMediaElementSource(this.element);
        this.source.connect(this.output);
        this.output.port.onmessage = ({ data }) => {
          if (data.type === 'next-cancelled') {
            const retired = this.retiredNext.get(data.epoch);
            if (retired && retired.decoder !== this.decoder)
              retired.decoder.destroy();
            this.retiredNext.delete(data.epoch);
            return;
          }
          if (data.type === 'transition') {
            const next =
              this.next?.epoch === data.epoch
                ? this.next
                : this.retiredNext.get(data.epoch);
            if (
              !next ||
              next.ownerEpoch !== this.epoch ||
              this.backend !== 'pcm'
            )
              return;
            if (this.next === next) this.next = null;
            this.retiredNext.delete(next.epoch);
            this.decoder.destroy();
            this.decoder = next.decoder;
            this.epoch = next.epoch;
            this.track = next.track;
            this.detectLoop(next.track);
            this.src = next.track.url;
            this.buffer = next.buffer;
            this._position = data.frames / this.context.sampleRate;
            this._duration = next.track.duration;
            this.ended = false;
            this._paused = !this.wantPlay;
            this.failed = false;
            this.waitingSince = 0;
            this.emit('loadedmetadata');
            this.emit('tracktransition');
            if (this.wantPlay) this.emit('playing');
            return;
          }
          if (data.type === 'pcm') {
            try {
              if (data.epoch === this.epoch)
                for (const callback of this.subscribers) {
                  try {
                    callback({ ...data, position: this.currentTime });
                  } catch (error) {
                    this.onError(`PCM observer failed: ${error.message}`);
                  }
                }
            } finally {
              this.output?.port.postMessage({ type: 'tap-ack' });
            }
            return;
          }
          if (data.epoch !== this.epoch || this.backend !== 'pcm') return;
          if (data.type === 'loopcycle') {
            this._position = data.frames / this.context.sampleRate;
            this.emit('loopcycle');
          }
          if (data.type === 'position') {
            this._position = Math.min(
              Number.isFinite(this.duration) ? this.duration : Infinity,
              data.frames / this.context.sampleRate,
            );
            this.bufferedFrames = data.buffered;
            this.emit('timeupdate');
          }
          if (data.type === 'waiting') {
            this.waitingSince ||= performance.now();
            this.emit('waiting');
          }
          if (data.type === 'playing') {
            this.waitingSince = 0;
            this.emit('playing');
          }
          if (data.type === 'ended') {
            this._position = data.frames / this.context.sampleRate;
            this._paused = true;
            this.ended = true;
            this.emit('ended');
          }
        };
        this.output.port.postMessage({
          type: 'tap',
          value: this.subscribers.size > 0,
        });
        this.watchdog = setInterval(() => {
          if (
            !this.paused &&
            this.backend === 'pcm' &&
            this.waitingSince &&
            performance.now() - this.waitingSince > 15000
          )
            this.decoder.fail(
              new Error(
                'Audio decoder stalled. Try another file or seek position.',
              ),
            );
        }, 1000);
      })();
    return this.graphPromise;
  }
  get activeLoop() {
    return this.loopMode === 'embedded' ? this.loopMetadata : null;
  }
  setLoopMode(mode) {
    if (!['off', 'embedded'].includes(mode))
      throw new Error('Invalid loop mode');
    if (this.loopMode === mode) return;
    const wasActive = !!this.activeLoop;
    this.loopMode = mode;
    this.cancelNext();
    if (this.backend === 'pcm' && (wasActive || this.activeLoop))
      this.seek(this.currentTime);
    this.usePCMForShortLoop();
    this.updateLoopTimer();
    this.emit('loopchange');
  }
  detectLoop(track) {
    const token = (this.loopToken = (this.loopToken || 0) + 1);
    this.loopMetadata = null;
    this.loopWarnings = [];
    this.loopPending = !!track.file && track.codec !== 'midi';
    this.loopPromise = null;
    this.updateLoopTimer();
    this.emit('loopchange');
    if (!this.loopPending) return;
    this.loopPromise = this.loopDecoder
      .request('loops', { file: track.file })
      .then((result) => {
        if (this.destroyed || token !== this.loopToken || this.track !== track)
          return;
        this.loopPending = false;
        this.loopMetadata = result.loop;
        this.loopWarnings = result.warnings;
        if (this.activeLoop) {
          this.cancelNext();
          if (this.backend === 'pcm' && this.buffer)
            this.seek(this.currentTime);
        }
        this.usePCMForShortLoop();
        this.updateLoopTimer();
        this.emit('loopchange');
      })
      .catch((error) => {
        if (
          token !== this.loopToken ||
          this.destroyed ||
          error.name === 'AbortError'
        )
          return;
        this.loopPending = false;
        this.loopWarnings = [error.message];
        this.usePCMForShortLoop();
        this.updateLoopTimer();
        this.emit('loopchange');
      });
  }
  updateLoopTimer() {
    clearInterval(this.loopTimer);
    this.loopTimer = null;
    if (
      this.backend === 'native' &&
      this.activeLoop &&
      this.wantPlay &&
      !this.paused
    )
      this.loopTimer = setInterval(() => this.checkNativeLoop(), 10);
  }
  usePCMForShortLoop() {
    const loop = this.activeLoop;
    if (
      this.backend === 'native' &&
      loop &&
      (loop.endFrameExclusive - loop.startFrame) / loop.sampleRate < 0.1
    )
      void this.fallback(this.epoch);
  }
  checkNativeLoop(atEnd = false) {
    const loop = this.activeLoop;
    if (!loop || this.backend !== 'native' || !this.wantPlay || this.failed)
      return false;
    if (this.element.seeking) {
      if (atEnd) void this.play();
      return atEnd;
    }
    if (atEnd && this.currentTime < loop.endFrameExclusive / loop.sampleRate) {
      void this.play();
      return true;
    }
    if (
      !atEnd &&
      (this.paused ||
        this.currentTime < loop.endFrameExclusive / loop.sampleRate)
    )
      return false;
    this.element.currentTime = loop.startFrame / loop.sampleRate;
    this.ended = false;
    if (atEnd) void this.play();
    this.emit('loopcycle');
    return true;
  }
  setEqualizer(values) {
    this.equalizerValues = equalizerValues(values);
    this.equalizer?.configure(this.equalizerValues);
  }
  nextEpoch() {
    return ++this.serial;
  }
  cancelNext() {
    const next = this.next;
    this.next = null;
    if (next) {
      this.retiredNext.set(next.epoch, next);
      this.output?.port.postMessage({
        type: 'next-source',
        value: null,
        cancelEpoch: next.epoch,
      });
    }
  }
  async prepareNext(track) {
    if (this.activeLoop || (this.loopMode === 'embedded' && this.loopPending)) {
      this.cancelNext();
      return;
    }
    if (
      this.next?.track.id === track?.id &&
      this.next?.ownerEpoch === this.epoch &&
      track
    )
      return;
    this.cancelNext();
    if (
      !track ||
      track.codec === 'midi' ||
      this.track?.codec === 'midi' ||
      this.backend !== 'pcm' ||
      !this.context ||
      this.failed
    )
      return;
    const decoder = new DecoderClient();
    const rate = this.context.sampleRate;
    const buffer = new SharedArrayBuffer(32 + rate * 8 * 2 * 4);
    const epoch = this.nextEpoch();
    const next = { track, decoder, buffer, epoch, ownerEpoch: this.epoch };
    this.next = next;
    decoder
      .request('stream', {
        file: track.file,
        buffer,
        rate,
        position: 0,
        duration: track.duration,
      })
      .then((result) => {
        if (
          this.decoder === decoder &&
          this.epoch === epoch &&
          !result.cancelled &&
          result.frames > 0
        ) {
          this._duration = result.frames / rate;
          this.emit('durationchange');
        }
        if (this.next === next && !result.cancelled && result.frames > 0)
          next.track.duration = result.frames / rate;
      })
      .catch((error) => {
        if (this.next === next) {
          this.cancelNext();
          this.onError(`Next track could not be prebuffered: ${error.message}`);
        } else if (this.decoder === decoder && !this.destroyed)
          this.report(error);
      });
    this.output.port.postMessage({
      type: 'next-source',
      value: { buffer, epoch },
    });
  }
  async play() {
    if (this.destroyed || !this.track) return;
    this.wantPlay = true;
    if (this.failed && this.backend === 'pcm') {
      this.failed = false;
      this.epoch = this.nextEpoch();
      this.decoder.cancel();
      return this.preparePCM(this.epoch, this.currentTime);
    }
    this.failed = false;
    const epoch = this.epoch;
    try {
      if (this.loopMode === 'embedded') await this.loopPromise;
      if (this.destroyed || epoch !== this.epoch || !this.wantPlay) return;
      await this.ensureGraph();
      if (this.destroyed || epoch !== this.epoch || !this.wantPlay) return;
      await this.context.resume();
      if (this.destroyed || epoch !== this.epoch || !this.wantPlay) return;
      if (this.ended) this.seek(0);
      this._paused = false;
      this.updateLoopTimer();
      this.ended = false;
      if (this.backend === 'native') await this.element.play();
      else if (this.backend === 'pcm')
        this.output.port.postMessage({ type: 'play', value: true });
      else return;
      this.emit('play');
    } catch (error) {
      if (epoch !== this.epoch || error.name === 'AbortError') return;
      if (error.name === 'NotSupportedError' && this.track) {
        if (this.backend === 'native') await this.fallback(epoch);
        return;
      }
      this.report(error);
    }
  }
  pause() {
    this.wantPlay = false;
    const wasPaused = this._paused;
    this._paused = true;
    this.updateLoopTimer();
    this.element.pause();
    this.output?.port.postMessage({ type: 'play', value: false });
    if (!wasPaused) this.emit('pause');
  }
  stop() {
    this.pause();
    this.seek(0);
  }
  load(track, autoplay = true) {
    this.clear();
    this.track = track;
    this.detectLoop(track);
    this.wantPlay = autoplay;
    this.src = track.url;
    this._duration = track.duration;
    this.ended = false;
    const mime = nativeMime(track);
    this.backend =
      mime && this.element.canPlayType(mime) && !track.forceWasm
        ? 'native'
        : 'pcm';
    if (this.backend === 'native') {
      this.output?.port.postMessage({
        type: 'source',
        mode: 'native',
        epoch: this.epoch,
      });
      this.element.src = track.url;
      this.element.load();
      this.emit('loadedmetadata');
      if (autoplay) void this.play();
    } else {
      const epoch = this.epoch;
      void this.preparePCM(epoch, 0);
    }
  }
  async fallback(epoch) {
    if (epoch !== this.epoch || this.backend !== 'native') return;
    const position = this.currentTime;
    this.backend = 'pcm';
    this.updateLoopTimer();
    this.element.pause();
    await this.preparePCM(epoch, position);
  }
  async preparePCM(epoch, position) {
    try {
      if (this.loopMode === 'embedded') await this.loopPromise;
      if (epoch !== this.epoch || this.destroyed) return;
      await this.ensureGraph();
      if (epoch !== this.epoch || this.destroyed) return;
      let soundFont;
      if (this.track.codec === 'midi') {
        this.soundFont ??= window.musicLibrary
          .soundFont(this.track.id)
          .then((bytes) => new Blob([bytes]));
        soundFont = await this.soundFont;
      }
      if (epoch !== this.epoch || this.destroyed) return;
      const loop = this.activeLoop;
      if (loop && position >= loop.endFrameExclusive / loop.sampleRate)
        position = loop.startFrame / loop.sampleRate;
      if (
        !globalThis.crossOriginIsolated ||
        typeof SharedArrayBuffer === 'undefined'
      )
        throw new Error(
          'Isolated PCM decoding is unavailable. Restart the application.',
        );
      const rate = this.context.sampleRate;
      if (
        loop &&
        Math.round(position * rate) >=
          Math.max(
            Math.round((loop.endFrameExclusive * rate) / loop.sampleRate),
            Math.round((loop.startFrame * rate) / loop.sampleRate) + 1,
          )
      )
        position = loop.startFrame / loop.sampleRate;
      const buffer = new SharedArrayBuffer(32 + rate * 8 * 2 * 4);
      this.buffer = buffer;
      this._position = position;
      this.bufferedFrames = 0;
      this.waitingSince = performance.now();
      this.output.port.postMessage({
        type: 'source',
        mode: 'pcm',
        buffer,
        positionFrames: Math.round(position * rate),
        loop: this.activeLoop,
        epoch,
      });
      this.output.port.postMessage({ type: 'play', value: !this.paused });
      this.emit('loadedmetadata');
      this.emit('waiting');
      this.decoder
        .request('stream', {
          file: this.track.file,
          codec: this.track.codec,
          soundFont,
          buffer,
          rate,
          position,
          duration: this.duration,
          loop: this.activeLoop,
        })
        .then((result) => {
          if (epoch === this.epoch && !result.cancelled && result.frames > 0) {
            this._duration = position + result.frames / rate;
            this.emit('durationchange');
          }
        })
        .catch((error) => {
          if (epoch === this.epoch && error.name !== 'AbortError')
            this.report(error);
        });
      if (this.wantPlay) await this.play();
    } catch (error) {
      if (epoch === this.epoch) this.report(error);
    }
  }
  seek(time) {
    this.cancelNext();
    if (!this.track || !Number.isFinite(time)) return;
    let position = Math.max(
      0,
      Math.min(time, Number.isFinite(this.duration) ? this.duration : Infinity),
    );
    const loop = this.activeLoop;
    if (loop && position >= loop.endFrameExclusive / loop.sampleRate)
      position = loop.startFrame / loop.sampleRate;
    this.ended = false;
    if (this.backend === 'native') {
      if (Number.isFinite(this.element.duration))
        this.element.currentTime = position;
    } else {
      this.epoch = this.nextEpoch();
      this.decoder.cancel();
      this._position = position;
      this.output?.port.postMessage({ type: 'play', value: false });
      void this.preparePCM(this.epoch, position);
    }
    this.emit('seeked');
    this.emit('timeupdate');
  }
  clear() {
    this.cancelNext();
    for (const next of this.retiredNext.values()) next.decoder.destroy();
    this.retiredNext.clear();
    this.failed = false;
    this.pause();
    this.epoch = this.nextEpoch();
    this.decoder.cancel();
    this.backend = 'none';
    this.track = null;
    this.soundFont = null;
    this.loopDecoder.cancel();
    this.loopPending = false;
    this.loopPromise = null;
    this.loopMetadata = null;
    this.loopWarnings = [];
    this.loopToken = (this.loopToken || 0) + 1;
    this.src = '';
    this._position = 0;
    this._duration = NaN;
    this.buffer = null;
    this.bufferedFrames = 0;
    this.waitingSince = 0;
    this.element.removeAttribute('src');
    this.element.load();
    this.output?.port.postMessage({
      type: 'source',
      mode: 'native',
      epoch: this.epoch,
    });
    this.emit('loopchange');
    this.emit('emptied');
  }
  report(error) {
    this.cancelNext();
    this.failed = true;
    this.soundFont = null;
    this.pause();
    this.decoder.cancel();
    this.onError(error.message || String(error));
  }
  subscribePCM(callback) {
    this.subscribers.add(callback);
    this.output?.port.postMessage({ type: 'tap', value: true });
    return () => {
      this.subscribers.delete(callback);
      this.output?.port.postMessage({
        type: 'tap',
        value: !!this.subscribers.size,
      });
    };
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clear();
    clearInterval(this.watchdog);
    clearInterval(this.loopTimer);
    this.loopDecoder.destroy();
    this.decoder.destroy();
    this.subscribers.clear();
    this.output?.port.postMessage({ type: 'close' });
    this.output?.disconnect();
    this.source?.disconnect();
    this.equalizer?.destroy();
    this.gain?.disconnect();
    this.analyser?.disconnect();
    if (this.context && this.context.state !== 'closed')
      void this.context.close().catch((error) => this.onError(error.message));
  }
}
