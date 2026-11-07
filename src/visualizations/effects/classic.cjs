function grid(ctx, width, height) {
  ctx.strokeStyle = '#ffffff0c';
  ctx.lineWidth = 1;
  for (let y = 0; y < height; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}
const bars = {
  id: 'bars',
  label: 'Bars',
  presets: [
    { id: 'classic', label: 'Classic spectrum' },
    { id: 'mirror', label: 'Mirror spectrum' },
    { id: 'radial', label: 'Spectrum wheel' },
  ],
  controls: [
    { key: 'count', label: 'Columns', min: 16, max: 64, step: 8, default: 48 },
  ],
  create: () => ({
    render({ ctx, width, height, data, palette, settings }) {
      grid(ctx, width, height);
      const count = Math.round(settings.count);
      const step = width / count;
      const gradient = ctx.createLinearGradient(0, height, 0, 0);
      palette.colors.forEach((color, i) => gradient.addColorStop(i / 2, color));
      ctx.fillStyle = gradient;
      for (let i = 0; i < count; i++) {
        const value = data.bands[Math.floor((i / count) * data.bands.length)];
        const size = value * height * 0.85;
        if (settings.preset === 'radial') {
          ctx.save();
          ctx.translate(width / 2, height / 2);
          ctx.rotate((i / count) * Math.PI * 2);
          ctx.fillStyle = palette.colors[i % 3];
          ctx.fillRect(
            -2,
            Math.min(width, height) * 0.12,
            Math.max(2, (Math.min(width, height) / count) * 0.4),
            value * Math.min(width, height) * 0.3,
          );
          ctx.restore();
        } else if (settings.preset === 'mirror')
          ctx.fillRect(
            i * step + 1,
            (height - size) / 2,
            Math.max(1, step - 3),
            size,
          );
        else {
          ctx.fillRect(
            i * step + 1,
            height - size,
            Math.max(1, step - 3),
            size,
          );
          // Segmented columns echo early software spectrum displays.
          ctx.fillStyle = palette.background;
          for (let y = height - 4; y > height - size; y -= 6)
            ctx.fillRect(i * step + 1, y, Math.max(1, step - 3), 1);
          ctx.fillStyle = gradient;
        }
      }
    },
  }),
};
const waves = {
  id: 'waves',
  label: 'Waves',
  presets: [
    { id: 'scope', label: 'Oscilloscope' },
    { id: 'ribbon', label: 'Phosphor ribbons' },
    { id: 'orbit', label: 'Circular scope' },
  ],
  controls: [
    {
      key: 'amplitude',
      label: 'Amplitude',
      min: 0.25,
      max: 2,
      step: 0.05,
      default: 1,
    },
    {
      key: 'thickness',
      label: 'Line width',
      min: 1,
      max: 4,
      step: 0.5,
      default: 1.5,
    },
  ],
  create: () => ({
    render({ ctx, width, height, data, palette, settings, sensitivity }) {
      grid(ctx, width, height);
      const lines = settings.preset === 'ribbon' ? 3 : 1;
      for (let line = 0; line < lines; line++) {
        ctx.strokeStyle = palette.colors[(line + 1) % 3];
        ctx.lineWidth = settings.thickness;
        ctx.beginPath();
        const count = Math.min(data.wave.length, Math.ceil(width * 2));
        for (let i = 0; i < count; i++) {
          const sample =
            (data.wave[Math.floor((i / count) * data.wave.length)] - 128) / 128;
          const amplitude = Math.max(
            -1,
            Math.min(1, sample * sensitivity * settings.amplitude),
          );
          let x = (i / (count - 1)) * width;
          let y =
            height / 2 +
            amplitude * height * 0.42 * (1 - line * 0.2) +
            (line - (lines - 1) / 2) * height * 0.07;
          if (settings.preset === 'orbit') {
            const angle = (i / (count - 1)) * Math.PI * 2;
            const radius = Math.min(width, height) * (0.25 + amplitude * 0.18);
            x = width / 2 + Math.cos(angle) * radius;
            y = height / 2 + Math.sin(angle) * radius;
          }
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
  }),
};
module.exports = { bars, waves };
