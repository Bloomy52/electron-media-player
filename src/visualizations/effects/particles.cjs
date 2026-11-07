const particles = {
  id: 'particles',
  label: 'Particles',
  presets: [
    { id: 'fountain', label: 'Prismatic fountain' },
    { id: 'nova', label: 'Starburst' },
  ],
  controls: [
    {
      key: 'density',
      label: 'Particle budget',
      min: 40,
      max: 320,
      step: 20,
      default: 160,
    },
    {
      key: 'size',
      label: 'Particle size',
      min: 1,
      max: 5,
      step: 0.5,
      default: 2.5,
    },
  ],
  create() {
    let points = [];
    let emission = 0;
    let sequence = 0;
    const reset = () => {
      points = [];
      emission = 0;
      sequence = 0;
    };
    return {
      reset,
      destroy: reset,
      render({ ctx, width, height, data, dt, palette, settings, active }) {
        const budget = Math.round(settings.density);
        if (active && data.energy > 0.005) {
          emission += dt * data.energy * budget * 1.5;
          while (emission >= 1 && points.length < budget) {
            emission--;
            sequence++;
            // A deterministic low-discrepancy sequence distributes real audio-driven emissions.
            const spread = (sequence * 0.61803398875) % 1;
            const angle =
              settings.preset === 'nova'
                ? spread * Math.PI * 2
                : -Math.PI / 2 + (spread - 0.5) * 1.3;
            const speed =
              Math.min(width, height) *
              (0.18 + data.energy * 0.6 + data.bass * 0.3);
            points.push({
              x: width / 2,
              y: settings.preset === 'nova' ? height / 2 : height * 0.85,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              life: 1,
              color: sequence % 3,
            });
          }
          emission = Math.min(1, emission);
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const p of points) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (settings.preset === 'fountain') p.vy += height * 0.35 * dt;
          p.life -= dt * 0.55;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = palette.colors[p.color];
          const radius = settings.size * (0.5 + p.life) * (1 + data.treble);
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.1, radius), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha *= 0.22;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.1, radius * 2.5), 0, Math.PI * 2);
          ctx.fill();
        }
        points = points.filter(
          (p) =>
            p.life > 0 && p.x > -30 && p.x < width + 30 && p.y < height + 30,
        );
      },
    };
  },
};
module.exports = { particles };
