// The render callback only copies PCM; FFmpeg never runs on the audio thread.
class PCMOutput extends AudioWorkletProcessor {
  constructor() {
    super();
    this.playing = false;
    this.mode = 'native';
    this.frames = 0;
    this.epoch = 0;
    this.tick = 0;
    this.tapBuffer = new Float32Array(4096);
    this.tapOffset = 0;
    this.tapDiscontinuity = false;
    this.tapEnabled = false;
    this.tapPending = false;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'source') {
        this.mode = data.mode;
        this.control = data.buffer ? new Int32Array(data.buffer, 0, 8) : null;
        this.samples = data.buffer ? new Float32Array(data.buffer, 32) : null;
        this.frames = data.positionFrames || 0;
        this.epoch = data.epoch;
        // Unknown until the first PCM callback: even a prefilled ring must announce playing.
        this.waiting = null;
        this.finished = false;
        this.tapOffset = 0;
        this.tapDiscontinuity = true;
      }
      if (data.type === 'play') this.playing = data.value;
      if (data.type === 'tap' && this.tapEnabled !== data.value) {
        this.tapEnabled = data.value === true;
        // A suspended observer must never join its old partial block to a later audio interval.
        this.tapOffset = 0;
        this.tapDiscontinuity = true;
      }
      if (data.type === 'tap-ack') this.tapPending = false;
      if (data.type === 'close') this.closed = true;
    };
  }
  process(inputs, outputs) {
    if (this.closed) return false;
    const output = outputs[0];
    const length = output[0].length;
    let count = 0;
    for (const channel of output) channel.fill(0);
    if (this.mode === 'native') {
      for (let channel = 0; channel < output.length; channel++) {
        const source = inputs[0]?.[channel] || inputs[0]?.[0];
        if (source) output[channel].set(source);
      }
    } else if (this.control && this.playing) {
      const available = Atomics.load(this.control, 2);
      count = Math.min(length, available);
      const capacity = this.samples.length / 2;
      const read = Atomics.load(this.control, 0);
      for (let i = 0; i < count; i++)
        for (let channel = 0; channel < output.length; channel++) {
          const value = this.samples[((read + i) % capacity) * 2 + channel];
          output[channel][i] = Number.isFinite(value) ? value : 0;
        }
      if (count) {
        Atomics.store(this.control, 0, (read + count) % capacity);
        Atomics.sub(this.control, 2, count);
        Atomics.notify(this.control, 2);
        this.frames += count;
      }
      const eof =
        Atomics.load(this.control, 5) && Atomics.load(this.control, 2) === 0;
      if (eof && !this.finished) {
        this.finished = true;
        this.playing = false;
        this.port.postMessage({
          type: 'ended',
          epoch: this.epoch,
          frames: this.frames,
        });
      }
      const waiting = count < length && !eof;
      if (waiting !== this.waiting) {
        this.waiting = waiting;
        if (waiting) Atomics.add(this.control, 6, 1);
        if (!eof)
          this.port.postMessage({
            type: waiting ? 'waiting' : 'playing',
            epoch: this.epoch,
          });
      }
    }
    if (++this.tick % 20 === 0 && this.mode === 'pcm')
      this.port.postMessage({
        type: 'position',
        frames: this.frames,
        buffered: this.control ? Atomics.load(this.control, 2) : 0,
        epoch: this.epoch,
      });
    if (this.tapEnabled) {
      if (this.tapPending) this.tapDiscontinuity = true;
      else {
        for (let i = 0; i < length; i++) {
          this.tapBuffer[this.tapOffset++] = output[0][i];
          this.tapBuffer[this.tapOffset++] = (output[1] || output[0])[i];
        }
        if (this.tapOffset === this.tapBuffer.length) {
          const data = this.tapBuffer;
          this.tapPending = true;
          this.port.postMessage(
            {
              type: 'pcm',
              epoch: this.epoch,
              data,
              sampleRate,
              channels: 2,
              discontinuity: this.tapDiscontinuity,
            },
            [data.buffer],
          );
          this.tapBuffer = new Float32Array(4096);
          this.tapOffset = 0;
          this.tapDiscontinuity = false;
        }
      }
    }
    return true;
  }
}
registerProcessor('wmp-pcm-output', PCMOutput);
