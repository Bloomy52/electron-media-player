const BAND_COUNT = 64;
class AudioAnalysis {
  constructor() {
    this.frequency = new Uint8Array(1024);
    this.wave = new Uint8Array(2048);
    this.bands = new Float32Array(BAND_COUNT);
    this.wave.fill(128);
    this.energy = 0;
    this.bass = 0;
    this.treble = 0;
  }
  sample(analyser, active, sensitivity, dt) {
    if (!active || !analyser) return this.reset();
    if (this.frequency.length !== analyser.frequencyBinCount) {
      this.frequency = new Uint8Array(analyser.frequencyBinCount);
      this.wave = new Uint8Array(analyser.fftSize);
    }
    analyser.getByteFrequencyData(this.frequency);
    analyser.getByteTimeDomainData(this.wave);
    let squared = 0;
    for (const value of this.wave) squared += ((value - 128) / 128) ** 2;
    this.energy = Math.min(
      1,
      Math.sqrt(squared / this.wave.length) * sensitivity * 3,
    );
    const mix = 1 - Math.exp(-Math.max(0, dt) * 18);
    for (let i = 0; i < BAND_COUNT; i++) {
      const start = Math.floor((i / BAND_COUNT) ** 2 * this.frequency.length);
      const end = Math.max(
        start + 1,
        Math.floor(((i + 1) / BAND_COUNT) ** 2 * this.frequency.length),
      );
      let sum = 0;
      for (let bin = start; bin < end; bin++) sum += this.frequency[bin];
      const target = Math.min(1, (sum / (end - start) / 255) * sensitivity);
      this.bands[i] += (target - this.bands[i]) * mix;
    }
    this.bass =
      this.bands.subarray(0, 16).reduce((sum, value) => sum + value, 0) / 16;
    this.treble =
      this.bands.subarray(40).reduce((sum, value) => sum + value, 0) / 24;
    return this;
  }
  reset() {
    this.frequency.fill(0);
    this.wave.fill(128);
    this.bands.fill(0);
    this.energy = 0;
    this.bass = 0;
    this.treble = 0;
    return this;
  }
}
module.exports = { AudioAnalysis };
