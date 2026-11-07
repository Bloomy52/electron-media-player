// Incremental parser for this core's bounded-header float32 WAV output device.
class FloatWavStream {
  constructor(onSamples) {
    this.onSamples = onSamples;
    this.header = new Uint8Array(0);
    this.started = false;
    this.carry = new Uint8Array(0);
  }
  write(bytes) {
    if (!this.started) {
      const next = new Uint8Array(this.header.length + bytes.length);
      next.set(this.header);
      next.set(bytes, this.header.length);
      this.header = next;
      if (next.length < 12) return;
      if (
        String.fromCharCode(...next.subarray(0, 4)) !== 'RIFF' ||
        String.fromCharCode(...next.subarray(8, 12)) !== 'WAVE'
      )
        throw new Error('Unexpected PCM stream header');
      const view = new DataView(next.buffer);
      let offset = 12;
      while (offset + 8 <= next.length) {
        const size = view.getUint32(offset + 4, true);
        const id = String.fromCharCode(...next.subarray(offset, offset + 4));
        if (id === 'data') {
          this.started = true;
          this.header = new Uint8Array(0);
          this.write(next.subarray(offset + 8));
          return;
        }
        if (size > 65536) throw new Error('PCM header exceeds limit');
        offset += 8 + size + (size % 2);
      }
      if (offset > 65536 || next.length > 131072)
        throw new Error('Invalid PCM header');
      return;
    }
    const data = new Uint8Array(this.carry.length + bytes.length);
    data.set(this.carry);
    data.set(bytes, this.carry.length);
    const length = data.length - (data.length % 8); // stereo frame = 2 float32 samples
    if (length) this.onSamples(new Float32Array(data.buffer, 0, length / 4));
    this.carry = data.slice(length);
  }
}
module.exports = { FloatWavStream };
