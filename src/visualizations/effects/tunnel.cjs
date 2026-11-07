const tunnel = {
  id: 'tunnel',
  label: 'Tunnel / Kaleidoscope',
  presets: [
    { id: 'tunnel', label: 'Neon passage' },
    { id: 'kaleidoscope', label: 'Prism chamber' },
  ],
  controls: [
    { key: 'sides', label: 'Facets', min: 3, max: 12, step: 1, default: 6 },
    { key: 'depth', label: 'Depth', min: 8, max: 28, step: 1, default: 18 },
  ],
  create: () => ({
    render({ ctx, width, height, data, time, palette, settings }) {
      ctx.translate(width / 2, height / 2);
      ctx.globalCompositeOperation = 'lighter';
      const sides = Math.round(settings.sides);
      const depth = Math.round(settings.depth);
      const size = Math.hypot(width, height) * 0.65;
      for (let ring = depth; ring >= 0; ring--) {
        const progress = ((ring + time * 2) % depth) / depth;
        const radius = (0.025 + progress ** 2) * size * (1 + data.bass * 0.18);
        const twist =
          time * 0.25 +
          (settings.preset === 'kaleidoscope' ? progress * 4 : progress * 0.5);
        ctx.strokeStyle = palette.colors[ring % 3];
        ctx.fillStyle = palette.colors[(ring + 1) % 3];
        ctx.globalAlpha = (0.12 + data.energy * 0.5) * (1 - progress * 0.55);
        ctx.lineWidth = 0.8 + progress * 2 + data.treble;
        ctx.beginPath();
        for (let side = 0; side <= sides; side++) {
          const angle = (side / sides) * Math.PI * 2 + twist;
          const band = data.bands[((side % sides) * 5 + ring) % 64];
          const r = radius * (1 + band * 0.15);
          const x = Math.cos(angle) * r;
          const y = Math.sin(angle) * r;
          if (!side) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          if (settings.preset === 'kaleidoscope')
            ctx.lineTo(
              Math.cos(angle + Math.PI / sides) *
                r *
                (0.5 + data.energy * 0.25),
              Math.sin(angle + Math.PI / sides) *
                r *
                (0.5 + data.energy * 0.25),
            );
        }
        ctx.closePath();
        ctx.stroke();
      }
    },
  }),
};
module.exports = { tunnel };
