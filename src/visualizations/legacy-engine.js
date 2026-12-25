import {
  createEngine,
  makeLevel,
  PRESETS,
  nativeSize,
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
import {
  wmpDelay,
  presentationRect,
  renderSize,
  barsSize,
  nextSelection,
} from './presentation.cjs';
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
    this.presentation = 'stretch';
    this.pacing = 'wmp';
    this.viewVisible = true;
    this.windowVisible = true;
    this.history = [];
    this.timer = null;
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
        [
          'emptied',
          'seeked',
          'pause',
          'waiting',
          'ended',
          'loadedmetadata',
        ].includes(event.type)
      )
        this.resetPCM();
      if (event.type === 'emptied' || event.type === 'loadedmetadata')
        this.waiting = false;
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
      'loadedmetadata',
      'seeked',
    ];
    for (const event of this.events)
      audio.addEventListener(event, this.onMedia);
    this.receivePCM = (packet) => {
      if (!this.legacy || !this.active || !this.canDraw) return;
      if (packet.discontinuity || packet.sampleRate !== this.rate)
        this.resetPCM(packet.sampleRate);
      this.pcm.push(packet.data, this.sensitivity);
    };
    this.visibility = () => {
      this.resetPCM();
      this.refresh();
    };
    document.addEventListener('visibilitychange', this.visibility);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas.parentElement);
    this.mode = 'legacy:bars';
    this.removeWindowVisibility =
      window.playerFiles?.onVisualizationVisibility?.((visible) =>
        this.setWindowVisible(visible),
      );
    const visibilityRevision = this.visibilityRevision || 0;
    window.playerFiles
      ?.visualizationVisible?.()
      .then((visible) => {
        if (
          !this.destroyed &&
          (this.visibilityRevision || 0) === visibilityRevision
        )
          this.setWindowVisible(visible);
      })
      .catch((error) =>
        this.dispatchEvent(
          new CustomEvent('visualizationerror', { detail: error.message }),
        ),
      );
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
    const key = `${this.generation}:${this.scope}`;
    if (this.catalogKey === key) return this.catalog;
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
    this.catalogKey = key;
    this.catalog = legacy;
    return legacy;
  }
  get definition() {
    return this.registry.get(this.mode);
  }
  get canDraw() {
    return (
      this.viewVisible &&
      this.windowVisible &&
      !document.hidden &&
      this.width > 0 &&
      this.height > 0
    );
  }
  setWindowVisible(visible) {
    this.visibilityRevision = (this.visibilityRevision || 0) + 1;
    this.windowVisible = visible === true;
    this.resetPCM();
    this.refresh();
  }
  // Stage size changes while undrawable (e.g. the macOS full-screen Space transition hides the
  // document) are deferred; apply them on return so the canvas is not left at its old size/offset.
  refresh() {
    if (this.layoutPending) this.resize();
    else this.invalidate();
  }
  setViewVisible(visible) {
    if (this.viewVisible === visible) return;
    this.viewVisible = visible;
    this.resize();
  }
  syncPCM() {
    const needed =
      !!this.legacy && this.active && this.canDraw && !this.destroyed;
    if (needed && !this.unsubscribe)
      this.unsubscribe = this.engine.subscribePCM(this.receivePCM);
    if (!needed && this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
      this.resetPCM();
    }
  }
  navigate(direction, family = false) {
    const selection = nextSelection(
      this.definitions(),
      this.mode,
      this.settings[this.mode]?.preset,
      direction,
      family,
    );
    if (!selection) return;
    if (selection.mode !== this.mode) this.mode = selection.mode;
    if (selection.preset !== undefined)
      this.configure({ preset: selection.preset });
    this.dispatchEvent(new Event('catalogchange'));
  }
  setPresentation(mode) {
    if (!['native', 'aspect', 'stretch'].includes(mode)) return;
    this.presentation = mode;
    this.resize();
  }
  setScale(scale) {
    if (!['original', 'auto', 0.5].includes(scale)) return;
    this.scale = scale;
    this.resize();
  }
  setPacing(pacing) {
    if (!['wmp', 15, 30, 60].includes(pacing)) return;
    this.pacing = pacing;
    if (this.custom) this.custom.fps = pacing === 'wmp' ? 30 : pacing;
    this.history.length = 0;
    this.invalidate();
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
    this.cancelFrame();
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
          foregroundColor:
            this.generation >= 10
              ? 0xa4eb0c
              : this.generation >= 9
                ? 0x89e116
                : null,
        },
      });
      this.presentKind = this.legacy.debug().present;
      this.resetPCM();
    } else {
      this.custom = new CustomVisualizations(this.canvas, this.engine);
      this.custom.fps = this.pacing === 'wmp' ? 30 : this.pacing;
      this.custom.suspended = !this.canDraw;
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
    this.history.length = 0;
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
    if (![7, 8, 9, 10, 11, 12].includes(version)) return;
    const oldMode = this.mode;
    const oldPreset = this.settings[this.mode]?.preset;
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
    if (
      oldMode === this.mode &&
      oldPreset === this.settings[this.mode]?.preset &&
      this.legacy
    ) {
      if (this.definition.vis === 'spikes')
        this.legacy.options.foregroundColor =
          version >= 10 ? 0xa4eb0c : version >= 9 ? 0x89e116 : null;
      this.resetPCM();
      this.resize();
    } else this.mode = this._mode;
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
    this.history.length = 0;
    this.resize();
  }
  restore(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (['period', 'extended', 'all'].includes(saved.scope))
      this.scope = saved.scope;
    if (['native', 'aspect', 'stretch'].includes(saved.presentation))
      this.presentation = saved.presentation;
    if (['wmp', 15, 30, 60].includes(saved.pacing)) this.pacing = saved.pacing;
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
      presentation: this.presentation,
      pacing: this.pacing,
      backend: this.backend,
      sensitivity: this.sensitivity,
      palette: this.palette,
      settings: this.settings,
    };
  }
  resize() {
    if (this.destroyed) return;
    const stage = this.canvas.parentElement;
    // Canvas positioning uses the inner box; the classic inset border must not crop the picture.
    this.width = stage.clientWidth;
    this.height = stage.clientHeight;
    this.layoutPending = !!this.legacy && !this.canDraw;
    if (this.legacy && this.canDraw) {
      const width = Math.max(16, this.width),
        height = Math.max(16, this.height);
      const preset = Number(this.settings[this.mode].preset);
      const native = nativeSize(
        this.definition.vis,
        width,
        height,
        preset,
        this.legacy.options,
      );
      const box = presentationRect(
        native[0],
        native[1],
        width,
        height,
        this.presentation,
      );
      this.legacy.setScale(
        this.presentation === 'native' ? 'original' : this.scale,
      );
      const bars =
        this.definition.vis === 'bars' &&
        this.definition.presets.some(
          (item) => Number(item.id) === preset && item.label === 'Bars',
        );
      this.legacy.resize(
        ...(bars
          ? barsSize(
              box.width,
              box.height,
              this.presentation,
              this.scale === 0.5 ? 0.5 : 1,
            )
          : renderSize(
              this.definition.vis,
              box.width,
              box.height,
              this.presentation,
            )),
      );
      Object.assign(this.legacyCanvas.style, {
        width: `${box.width}px`,
        height: `${box.height}px`,
        left: `${box.left}px`,
        top: `${box.top}px`,
        imageRendering: bars ? 'pixelated' : '',
      });
    }
    this.custom?.resize();
    this.invalidate();
  }
  cancelFrame() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    if (this.timer !== null) clearTimeout(this.timer);
    this.frame = this.timer = null;
  }
  invalidate() {
    if (this.destroyed) return;
    this.cancelFrame();
    this.syncPCM();
    this.due = 0;
    if (this.custom) {
      this.custom.sensitivity = this.sensitivity;
      this.custom.palette = this.palette;
      this.custom.suspended = !this.canDraw;
      this.custom.invalidate();
      return;
    }
    if (this.canDraw) this.frame = requestAnimationFrame(this.draw);
  }
  schedule() {
    this.timer = setTimeout(
      () => {
        this.timer = null;
        if (!this.destroyed && this.canDraw)
          this.frame = requestAnimationFrame(this.draw);
      },
      Math.max(0, this.due - performance.now() - 16),
    );
  }
  draw(timestamp) {
    this.frame = null;
    if (this.destroyed || !this.canDraw || !this.legacy) return;
    if (timestamp < this.due - 2) {
      this.schedule();
      return;
    }
    this.pcm.fill(this.level);
    this.level.state = this.active
      ? 2
      : this.engine.ended || !this.engine.track
        ? 0
        : 1;
    const start = performance.now();
    try {
      this.legacy.render(this.level);
      this.legacy.present();
    } catch (error) {
      this.dispatchEvent(
        new CustomEvent('visualizationerror', { detail: error.message }),
      );
      return;
    }
    const elapsed = performance.now() - start;
    // WMP arms its timer after Render; no busy rAF loop and no catch-up after stalls/occlusion.
    const step = this.pacing === 'wmp' ? 1000 / 30 : 1000 / this.pacing;
    const anchor = timestamp - this.due < step ? this.due : timestamp;
    this.due =
      this.pacing === 'wmp'
        ? anchor + elapsed + wmpDelay(this.history, elapsed)
        : anchor + step;
    this.lastTime = timestamp;
    const pausedParticle =
      this.pacing === 'wmp' &&
      this.definition.vis === 'particle' &&
      this.engine.track &&
      this.engine.paused &&
      !this.engine.ended;
    if (this.active || pausedParticle) this.schedule();
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancelFrame();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.removeWindowVisibility?.();
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.visibility);
    for (const event of this.events)
      this.engine.removeEventListener(event, this.onMedia);
    this.custom?.destroy();
    this.releaseCanvas();
    this.pcm = this.level = this.custom = null;
  }
}
