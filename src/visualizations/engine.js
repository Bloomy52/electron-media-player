export class Visualizations {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.engine = engine;
    this.mode = 'bars';
    this.frequency = new Uint8Array(1024);
    this.wave = new Uint8Array(2048);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.draw = this.draw.bind(this);
    this.frame = requestAnimationFrame(this.draw);
  }
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * ratio);
    this.canvas.height = Math.round(rect.height * ratio);
  }
  draw() {
    const { canvas, engine } = this;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#020816';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#10233b';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    const active =
      engine.analyser && !engine.audio.paused && !engine.audio.ended;
    if (this.mode === 'bars') {
      this.frequency.fill(0);
      if (active) engine.analyser.getByteFrequencyData(this.frequency);
      const count = 64;
      const step = w / count;
      const gradient = ctx.createLinearGradient(0, h, 0, 0);
      gradient.addColorStop(0, '#164ac8');
      gradient.addColorStop(0.55, '#38b8ee');
      gradient.addColorStop(1, '#b8ffdd');
      ctx.fillStyle = gradient;
      for (let i = 0; i < count; i++) {
        const start = Math.floor((i / count) ** 2 * 850);
        const end = Math.max(
          start + 1,
          Math.floor(((i + 1) / count) ** 2 * 850),
        );
        let value = 0;
        for (let bin = start; bin < end; bin++) value += this.frequency[bin];
        const height = (value / (end - start) / 255) * h * 0.9;
        ctx.fillRect(i * step + 1, h - height, Math.max(1, step - 3), height);
      }
    } else {
      this.wave.fill(128);
      if (active) engine.analyser.getByteTimeDomainData(this.wave);
      ctx.strokeStyle = '#65e2ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < this.wave.length; i++) {
        const x = (i / (this.wave.length - 1)) * w;
        const y = (this.wave[i] / 255) * h;
        if (!i) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    this.frame = requestAnimationFrame(this.draw);
  }
  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
  }
}
