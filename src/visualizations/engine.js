import { AudioAnalysis } from './analysis.cjs';
import {
  VisualizationRegistry,
  normalizeSettings,
  palettes,
} from './registry.cjs';
import { bars, waves } from './effects/classic.cjs';
import { flow } from './effects/flow.cjs';
import { particles } from './effects/particles.cjs';
import { geometry } from './effects/geometry.cjs';
import { tunnel } from './effects/tunnel.cjs';

export const registry = new VisualizationRegistry()
  .register(bars)
  .register(waves)
  .register(flow)
  .register(particles)
  .register(geometry)
  .register(tunnel);
export class Visualizations {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.analysis = new AudioAnalysis();
    this.settings = {};
    this.sensitivity = 1;
    this.palette = 'ice';
    this.width = 0;
    this.height = 0;
    this.time = 0;
    this.lastTime = null;
    this.frame = null;
    this.destroyed = false;
    this.waiting = false;
    this.suspended = false;
    this.fps = 60;
    this.draw = this.draw.bind(this);
    this.onMedia = (event) => {
      this.waiting =
        event.type === 'waiting'
          ? true
          : ['playing', 'play', 'loadeddata'].includes(event.type)
            ? false
            : this.waiting;
      if (!this.active) {
        this.analysis.reset();
        this.effect?.reset?.();
      }
      this.invalidate();
    };
    this.mediaEvents = [
      'play',
      'playing',
      'pause',
      'ended',
      'emptied',
      'waiting',
      'loadeddata',
      'seeked',
    ];
    for (const event of this.mediaEvents)
      engine.audio.addEventListener(event, this.onMedia);
    this.onVisibility = () => this.invalidate();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.mode = 'bars';
    this.resize();
  }
  get active() {
    return (
      !!this.engine.analyser &&
      !this.engine.audio.paused &&
      !this.engine.audio.ended &&
      !this.waiting
    );
  }
  get mode() {
    return this.definition.id;
  }
  set mode(id) {
    const definition = registry.get(id);
    if (!definition || this.destroyed) return;
    this.effect?.destroy?.();
    this.definition = definition;
    this.effect = definition.create();
    this.settings[id] = normalizeSettings(definition, this.settings[id]);
    this.analysis.reset();
    this.time = 0;
    this.invalidate();
  }
  configure(values) {
    this.settings[this.mode] = normalizeSettings(this.definition, {
      ...this.settings[this.mode],
      ...values,
    });
    this.effect.reset?.();
    this.invalidate();
  }
  restore(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (Number.isFinite(saved.sensitivity))
      this.sensitivity = Math.min(3, Math.max(0.25, saved.sensitivity));
    if (Object.hasOwn(palettes, saved.palette)) this.palette = saved.palette;
    for (const definition of registry.list())
      this.settings[definition.id] = normalizeSettings(
        definition,
        saved.settings?.[definition.id],
      );
    this.mode = registry.get(saved.mode) ? saved.mode : 'bars';
  }
  serialize() {
    return {
      mode: this.mode,
      sensitivity: this.sensitivity,
      palette: this.palette,
      settings: this.settings,
    };
  }
  resize() {
    if (this.destroyed) return;
    const rect = this.canvas.getBoundingClientRect();
    this.width = rect.width;
    this.height = rect.height;
    // Bound full-screen backing-store cost on Retina/4K displays.
    this.ratio = Math.min(
      devicePixelRatio || 1,
      1.5,
      Math.sqrt(2_100_000 / Math.max(1, rect.width * rect.height)),
    );
    this.canvas.width = Math.round(rect.width * this.ratio);
    this.canvas.height = Math.round(rect.height * this.ratio);
    this.effect?.reset?.();
    this.invalidate();
  }
  invalidate() {
    if (this.destroyed) return;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.lastTime = null;
    if (
      !this.suspended &&
      !document.hidden &&
      this.width > 0 &&
      this.height > 0
    )
      this.frame = requestAnimationFrame(this.draw);
  }
  draw(timestamp) {
    this.frame = null;
    if (
      this.destroyed ||
      this.suspended ||
      document.hidden ||
      this.width <= 0 ||
      this.height <= 0
    )
      return;
    // Cap work at 60 fps on high-refresh displays; retain elapsed time for smoothing.
    if (
      this.lastTime !== null &&
      timestamp - this.lastTime < 1000 / this.fps - 1
    ) {
      this.frame = requestAnimationFrame(this.draw);
      return;
    }
    const dt = Math.min(
      0.05,
      this.lastTime === null ? 1 / 60 : (timestamp - this.lastTime) / 1000,
    );
    this.lastTime = timestamp;
    const data = this.analysis.sample(
      this.engine.analyser,
      this.active,
      this.sensitivity,
      dt,
    );
    if (this.active && data.energy > 0.001)
      this.time += dt * (0.2 + data.energy * 2);
    const palette = palettes[this.palette];
    this.ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    this.ctx.fillStyle = palette.background;
    this.ctx.fillRect(0, 0, this.width, this.height);
    this.ctx.save();
    this.effect.render({
      ctx: this.ctx,
      width: this.width,
      height: this.height,
      data,
      palette,
      dt,
      time: this.time,
      sensitivity: this.sensitivity,
      active: this.active,
      settings: this.settings[this.mode],
    });
    this.ctx.restore();
    if (this.active) this.frame = requestAnimationFrame(this.draw);
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const event of this.mediaEvents)
      this.engine.audio.removeEventListener(event, this.onMedia);
    this.effect.destroy?.();
    this.analysis.reset();
  }
}
