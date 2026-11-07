const { spectrumAt } = require('./spectrum.cjs');
const geometry = {
  id: 'geometry',
  label: 'Geometry',
  presets: [
    { id: 'mandala', label: 'Electric mandala' },
    { id: 'spirograph', label: 'Chromatic spirograph' },
  ],
  controls: [
    {
      key: 'symmetry',
      label: 'Symmetry',
      min: 3,
      max: 16,
      step: 1,
      default: 7,
    },
    { key: 'detail', label: 'Echoes', min: 2, max: 8, step: 1, default: 5 },
  ],
  create: () => ({
    render({ ctx, width, height, data, time, palette, settings }) {
      ctx.translate(width / 2, height / 2);
      ctx.globalCompositeOperation = 'lighter';
      const size = Math.min(width, height) * 0.43;
      const symmetry = Math.round(settings.symmetry);
      for (let echo = 0; echo < Math.round(settings.detail); echo++) {
        ctx.strokeStyle = palette.colors[echo % 3];
        ctx.globalAlpha = 0.18 + data.energy * 0.5;
        ctx.lineWidth = 1 + data.bass * 2;
        ctx.beginPath();
        for (let i = 0; i <= 256; i++) {
          const angle = (i / 256) * Math.PI * 2;
          const band = spectrumAt(data.bands, (1 + Math.cos(angle)) / 2);
          const base = size * (1 - echo * 0.08);
          let x;
          let y;
          if (settings.preset === 'spirograph') {
            x =
              base *
              (0.6 * Math.cos(angle) +
                (0.1 + data.energy * 0.25) *
                  Math.cos(symmetry * angle + time + echo * 0.2));
            y =
              base *
              (0.6 * Math.sin(angle) -
                (0.1 + band * 0.3) *
                  Math.sin(symmetry * angle + time + echo * 0.2));
          } else {
            const radius =
              base *
              (0.6 +
                Math.sin(angle * symmetry + time + echo * 0.4) *
                  (0.08 + band * 0.25 + data.energy * 0.12));
            x = Math.cos(angle + time * 0.12) * radius;
            y = Math.sin(angle + time * 0.12) * radius;
          }
          if (!i) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
    },
  }),
};
module.exports = { geometry };
