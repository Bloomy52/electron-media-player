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
        this.next = null;
        this.mode = data.mode;
        this.control = data.buffer ? new Int32Array(data.buffer, 0, 8) : null;
        this.samples = data.buffer ? new Float32Array(data.buffer, 32) : null;
        this.frames = data.positionFrames || 0;
        this.loop = data.loop
          ? {
              start: Math.round(
                (data.loop.startFrame * sampleRate) / data.loop.sampleRate,
              ),
              end: Math.round(
                (data.loop.endFrameExclusive * sampleRate) /
                  data.loop.sampleRate,
              ),
            }
          : null;
        if (this.loop)
          this.loop.end = Math.max(this.loop.end, this.loop.start + 1);
        if (this.loop && this.frames >= this.loop.end)
          this.frames = this.loop.start;
        this.epoch = data.epoch;
        // Unknown until the first PCM callback: even a prefilled ring must announce playing.
        this.waiting = null;
        this.finished = false;
        this.tapOffset = 0;
        this.tapDiscontinuity = true;
      }
      if (data.type === 'next-source') {
        if (data.value) this.next = data.value;
        else if (data.cancelEpoch !== undefined) {
          if (this.next?.epoch === data.cancelEpoch) this.next = null;
          this.port.postMessage({
            type: 'next-cancelled',
            epoch: data.cancelEpoch,
          });
        } else this.next = null;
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
    let cycles = 0;
    for (const channel of output) channel.fill(0);
    if (this.mode === 'native') {
      for (let channel = 0; channel < output.length; channel++) {
        const source = inputs[0]?.[channel] || inputs[0]?.[0];
        if (source) output[channel].set(source);
      }
    } else if (this.control && this.playing) {
      let offset = 0;
      let eof = false;
      while (offset < length) {
        const available = Atomics.load(this.control, 2);
        const take = Math.min(
          length - offset,
          available,
          this.loop ? this.loop.end - this.frames : Infinity,
        );
        const capacity = this.samples.length / 2;
        const read = Atomics.load(this.control, 0);
        for (let i = 0; i < take; i++)
          for (let channel = 0; channel < output.length; channel++) {
            const value = this.samples[((read + i) % capacity) * 2 + channel];
            output[channel][offset + i] = Number.isFinite(value) ? value : 0;
          }
        if (take) {
          Atomics.store(this.control, 0, (read + take) % capacity);
          Atomics.sub(this.control, 2, take);
          Atomics.notify(this.control, 2);
          this.frames += take;
          count += take;
          offset += take;
          if (this.loop && this.frames >= this.loop.end) {
            this.frames = this.loop.start;
            cycles++;
          }
        }
        eof =
          !!Atomics.load(this.control, 5) &&
          Atomics.load(this.control, 2) === 0;
        if (eof && this.next) {
          const nextControl = new Int32Array(this.next.buffer, 0, 8);
          if (Atomics.load(nextControl, 2) > 0) {
            this.control = nextControl;
            this.samples = new Float32Array(this.next.buffer, 32);
            this.epoch = this.next.epoch;
            this.next = null;
            this.frames = 0;
            this.tapOffset = 0;
            this.tapDiscontinuity = true;
            this.finished = false;
            this.waiting = null;
            this.port.postMessage({
              type: 'transition',
              epoch: this.epoch,
              frames: 0,
            });
            eof = false;
            continue;
          }
        }
        if (take && offset < length && !eof) continue;
        break;
      }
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
    if (cycles)
      this.port.postMessage({
        type: 'loopcycle',
        epoch: this.epoch,
        frames: this.frames,
        cycles,
      });
    if (++this.tick % 20 === 0 && this.mode === 'pcm')
      this.port.postMessage({
        type: 'position',
        frames: this.frames,
        buffered: this.control ? Atomics.load(this.control, 2) : 0,
        epoch: this.epoch,
      });
    if (this.tapEnabled) {
      // Keep collecting during the acknowledgment round trip, which can span
      // several audio callbacks on Windows without the observer falling behind.
      {
        for (let i = 0; i < length; i++) {
          this.tapBuffer[this.tapOffset++] = output[0][i];
          this.tapBuffer[this.tapOffset++] = (output[1] || output[0])[i];
        }
        if (this.tapOffset === this.tapBuffer.length && this.tapPending) {
          // Drop only when the observer is a whole block behind; memory stays bounded.
          this.tapOffset = 0;
          this.tapDiscontinuity = true;
        } else if (this.tapOffset === this.tapBuffer.length) {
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
