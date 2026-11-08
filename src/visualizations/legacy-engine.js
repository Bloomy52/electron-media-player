import {
  createEngine,
  makeLevel,
  PRESETS,
} from '../../vendor/wmp-legacy-visualizers/src/index.ts';
import {
  CATALOG,
  versionsOf,
} from '../../vendor/wmp-legacy-visualizers/src/catalog.ts';
import { createPcmSource } from '../../vendor/wmp-legacy-visualizers/src/audio/pcm.ts';
import { catalogFor } from './compatibility.cjs';
import {
  Visualizations as CustomVisualizations,
  registry as customRegistry,
} from './engine';
import { normalizeSettings } from './registry.cjs';

export class Visualizations extends EventTarget {
  constructor(canvas, audio) {
    super();
    this.canvas = canvas;
    this.engine = audio;
    this.generation = 8;
    this.scope = 'period';
    this.scale = 'original';
    this.backend = 'auto';
    this.sensitivity = 1;
    this.palette = 'ice';
    this.settings = {};
    this.frame = null;
    this.waiting = false;
    this.draw = this.draw.bind(this);
    this.registry = {
      list: () => this.definitions(),
      get: (id) => this.definitions().find((d) => d.id === id),
    };
    this.createCanvas();
    this.onMedia = (event) => {
      this.waiting =
        event.type === 'waiting'
          ? true
          : ['playing', 'play', 'loadeddata'].includes(event.type)
            ? false
            : this.waiting;
      if (
        ['emptied', 'seeked', 'pause', 'waiting', 'ended'].includes(event.type)
      )
        this.resetPCM();
      this.invalidate();
    };
    this.events = [
      'play',
      'playing',
      'pause',
      'ended',
      'emptied',
      'waiting',
      'loadeddata',
      'seeked',
    ];
    for (const event of this.events)
      audio.addEventListener(event, this.onMedia);
    this.unsubscribe = audio.subscribePCM((packet) => {
      if (
        !this.legacy ||
        !this.active ||
        document.hidden ||
        !this.width ||
        !this.height
      )
        return;
      if (packet.discontinuity || packet.sampleRate !== this.rate)
        this.resetPCM(packet.sampleRate);
      this.pcm.push(packet.data, this.sensitivity);
    });
    this.visibility = () => {
      this.resetPCM();
      this.invalidate();
    };
    document.addEventListener('visibilitychange', this.visibility);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas.parentElement);
    this.mode = 'legacy:bars';
  }
  createCanvas() {
    this.legacyCanvas = document.createElement('canvas');
    this.legacyCanvas.id = 'legacy-visual';
    this.legacyCanvas.setAttribute(
      'aria-label',
      'Historical audio visualization',
    );
    this.canvas.after(this.legacyCanvas);
    // CanvasLike proxy forces upstream's unchanged 2D fallback when explicitly selected.
    this.target =
      this.backend === '2d'
        ? new Proxy(this.legacyCanvas, {
            get: (canvas, key) =>
              key === 'getContext'
                ? (type, options) =>
                    type === 'webgl2' ? null : canvas.getContext(type, options)
                : typeof canvas[key] === 'function'
                  ? canvas[key].bind(canvas)
                  : canvas[key],
            set: (canvas, key, value) => {
              canvas[key] = value;
              return true;
            },
          })
        : this.legacyCanvas;
  }
  definitions() {
    const legacy = catalogFor(CATALOG, PRESETS, this.generation, this.scope);
    if (this.scope === 'all')
      legacy.push(
        ...customRegistry.list().map((d) => ({
          ...d,
          id: `custom:${d.id}`,
          category: 'Original custom effect',
          label: `${d.label} (custom)`,
        })),
      );
    return legacy;
  }
  get definition() {
    return this.registry.get(this.mode);
  }
  get active() {
    return !this.engine.paused && !this.engine.ended && !this.waiting;
  }
  get mode() {
    return this._mode;
  }
  set mode(id) {
    const definition = this.registry.get(id);
    if (!definition || this.destroyed) return;
    this.custom?.destroy();
    this.custom = null;
    this.legacy = null; // Drop old raw engine/surface; upstream presenter is reused on this canvas.
    this._mode = id;
    this.settings[id] = normalizeSettings(definition, this.settings[id]);
    const isLegacy = id.startsWith('legacy:');
    this.canvas.hidden = isLegacy;
    this.legacyCanvas.hidden = !isLegacy;
    if (isLegacy) {
      this.legacy = createEngine(definition.vis, this.target, {
        preset: Number(this.settings[id].preset),
        scale: this.scale,
        options: {
          intended: false,
          fps: 30,
          foregroundColor: this.generation >= 9 ? 0x89e116 : null,
        },
      });
      this.presentKind = this.legacy.debug().present;
      this.resetPCM();
    } else {
      this.custom = new CustomVisualizations(this.canvas, this.engine);
      this.custom.restore({
        mode: id.slice(7),
        sensitivity: this.sensitivity,
        palette: this.palette,
        settings: Object.fromEntries(
          Object.entries(this.settings)
            .filter(([key]) => key.startsWith('custom:'))
            .map(([key, value]) => [key.slice(7), value]),
        ),
      });
    }
    this.resize();
  }
  resetPCM(rate = this.engine.context?.sampleRate || 48000) {
    this.rate = rate;
    this.pcm = createPcmSource(rate);
    const buildVersion =
      this.scope === 'all' && this.definition?.vis
        ? versionsOf(
            this.definition.vis,
            Number(this.settings[this.mode]?.preset),
          )[1]
        : this.generation;
    this.pcm.setBuild(
      buildVersion <= 8
        ? 'wmp7'
        : buildVersion <= 10
          ? 'wmp9'
          : buildVersion === 11
            ? 'wmp11'
            : 'wmp12',
      this.definition?.vis === 'musical',
    );
    this.level = makeLevel();
  }
  setGeneration(id) {
    const version = Number(id);
    if (![7, 8, 9].includes(version)) return;
    const previous = this.definition?.presets.find(
      (p) => p.id === this.settings[this.mode]?.preset,
    )?.label;
    this.generation = version;
    if (this.scope === 'all') {
      // An unrestricted selection is independent of the interface; preserve its live engine state.
      this.dispatchEvent(new Event('catalogchange'));
      return;
    }
    if (!this.registry.get(this.mode)) this._mode = 'legacy:bars';
    const definition = this.definition;
    if (this.scope !== 'all') {
      const same = definition.presets.find((p) => p.label === previous);
      if (same) this.settings[this.mode] = { preset: same.id };
    }
    this.mode = this._mode;
    this.dispatchEvent(new Event('catalogchange'));
  }
  setScope(scope) {
    if (!['period', 'extended', 'all'].includes(scope)) return;
    this.scope = scope;
    if (!this.registry.get(this.mode)) this._mode = 'legacy:bars';
    this.mode = this._mode;
    this.dispatchEvent(new Event('catalogchange'));
  }
  setBackend(backend) {
    if (!['auto', '2d'].includes(backend) || this.backend === backend) return;
    this.releaseCanvas();
    this.backend = backend;
    this.createCanvas();
    this.mode = this._mode;
  }
  releaseCanvas() {
    if (this.presentKind === 'webgl2')
      this.legacyCanvas
        .getContext('webgl2')
        ?.getExtension('WEBGL_lose_context')
        ?.loseContext();
    this.legacy = null;
    this.presentKind = null;
    this.legacyCanvas.width = this.legacyCanvas.height = 1;
    this.legacyCanvas.remove();
  }
  configure(values) {
    this.settings[this.mode] = normalizeSettings(this.definition, {
      ...this.settings[this.mode],
      ...values,
    });
    if (this.legacy)
      this.legacy.setPreset(Number(this.settings[this.mode].preset));
    if (this.legacy) this.resetPCM();
    this.custom?.configure(values);
    this.invalidate();
  }
  restore(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (['period', 'extended', 'all'].includes(saved.scope))
      this.scope = saved.scope;
    if (['original', 'auto', 0.5].includes(saved.scale))
      this.scale = saved.scale;
    this.sensitivity = Number.isFinite(saved.sensitivity)
      ? Math.max(0.25, Math.min(3, saved.sensitivity))
      : 1;
    if (['ice', 'ember', 'aurora', 'acid'].includes(saved.palette))
      this.palette = saved.palette;
    this.settings =
      saved.settings && typeof saved.settings === 'object'
        ? saved.settings
        : {};
    // Old approximate effects stay available in All Visualizations; default upgrade uses historical Bars.
    this.mode = this.registry.get(saved.mode) ? saved.mode : 'legacy:bars';
    if (saved.backend === '2d') this.setBackend('2d');
  }
  serialize() {
    return {
      mode: this.mode,
      scope: this.scope,
      scale: this.scale,
      backend: this.backend,
      sensitivity: this.sensitivity,
      palette: this.palette,
      settings: this.settings,
    };
  }
  resize() {
    if (this.destroyed) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = rect.width;
    this.height = rect.height;
    this.legacy?.resize(
      Math.max(16, Math.round(rect.width)),
      Math.max(16, Math.round(rect.height)),
    );
    this.custom?.resize();
    this.invalidate();
  }
  invalidate() {
    if (this.destroyed) return;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.lastTime = null;
    if (this.custom) {
      this.custom.sensitivity = this.sensitivity;
      this.custom.palette = this.palette;
      this.custom.invalidate();
      return;
    }
    if (!document.hidden && this.width > 0 && this.height > 0)
      this.frame = requestAnimationFrame(this.draw);
  }
  draw(timestamp) {
    this.frame = null;
    if (
      this.destroyed ||
      document.hidden ||
      !this.legacy ||
      !this.width ||
      !this.height
    )
      return;
    if (this.lastTime !== null && timestamp - this.lastTime < 1000 / 30 - 1) {
      this.frame = requestAnimationFrame(this.draw);
      return;
    }
    this.lastTime = timestamp;
    this.pcm.fill(this.level);
    this.level.state = this.active
      ? 2
      : this.engine.ended || !this.engine.track
        ? 0
        : 1;
    try {
      this.legacy.render(this.level);
      this.legacy.present();
    } catch (error) {
      this.dispatchEvent(
        new CustomEvent('visualizationerror', { detail: error.message }),
      );
      return;
    }
    if (this.active) this.frame = requestAnimationFrame(this.draw);
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.unsubscribe();
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.visibility);
    for (const event of this.events)
      this.engine.removeEventListener(event, this.onMedia);
    this.custom?.destroy();
    this.releaseCanvas();
    this.pcm = this.level = this.custom = null;
  }
}
