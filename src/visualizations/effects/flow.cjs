const { spectrumAt } = require('./spectrum.cjs');
// Original layered flow fields, inspired by the fluid feel of early visualizers.
const flow = {
  id: 'flow',
  label: 'Alchemy · Flow',
  presets: [
    { id: 'silk', label: 'Liquid silk' },
    { id: 'bloom', label: 'Plasma bloom' },
  ],
  controls: [
    { key: 'layers', label: 'Ribbons', min: 4, max: 18, step: 1, default: 10 },
    {
      key: 'speed',
      label: 'Flow speed',
      min: 0.2,
      max: 2,
      step: 0.1,
      default: 0.8,
    },
  ],
  create: () => ({
    render({ ctx, width, height, data, time, palette, settings }) {
      const layers = Math.round(settings.layers);
      const phase = time * settings.speed;
      ctx.globalCompositeOperation = 'lighter';
      for (let layer = 0; layer < layers; layer++) {
        const offset = (layer / layers) * Math.PI * 2;
        ctx.strokeStyle = palette.colors[layer % 3];
        ctx.lineWidth = 1 + data.energy * 2;
        ctx.globalAlpha = 0.16 + data.energy * 0.44;
        ctx.beginPath();
        for (let i = 0; i <= 128; i++) {
          const u = i / 128;
          const band = spectrumAt(
            data.bands,
            settings.preset === 'bloom'
              ? (1 + Math.cos(u * Math.PI * 2)) / 2
              : u,
          );
          let x;
          let y;
          if (settings.preset === 'bloom') {
            const a = u * Math.PI * 2;
            const r =
              Math.min(width, height) *
              (0.18 +
                (layer / layers) * 0.18 +
                Math.sin(a * 3 + phase + offset) * (0.015 + band * 0.13));
            x = width / 2 + Math.cos(a + phase * 0.2) * r;
            y = height / 2 + Math.sin(a + phase * 0.2) * r;
          } else {
            x = u * width;
            y =
              height *
              (0.5 +
                Math.sin(u * 5 + phase + offset) * (0.06 + data.energy * 0.2) +
                Math.cos(u * 11 - phase * 0.7 + offset) *
                  (0.025 + band * 0.16));
          }
          if (!i) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
  }),
};
module.exports = { flow };
