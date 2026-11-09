import { setupVisualizationMenu } from './menu';
import { palettes } from './registry.cjs';

export function setupVisualizationControls(visuals, onChange, onError) {
  const registry = visuals.registry;
  const $ = (id) => document.getElementById(id);
  const stage = $('visual-stage');
  const option = (value, label) => {
    const element = document.createElement('option');
    element.value = value;
    element.textContent = label;
    return element;
  };
  $('mode').replaceChildren(
    ...registry.list().map((item) => option(item.id, item.label)),
  );
  $('palette').replaceChildren(
    ...Object.entries(palettes).map(([id, item]) => option(id, item.label)),
  );
  function refresh() {
    $('mode').replaceChildren(
      ...registry
        .list()
        .map((item) => option(item.id, `${item.label} — ${item.category}`)),
    );
    const definition = registry.get(visuals.mode);
    $('visual-scope').value = visuals.scope;
    $('visual-presentation').value = visuals.presentation;
    $('visual-pacing').value = String(visuals.pacing);
    $('visual-scale').disabled =
      visuals.presentation === 'native' || !visuals.supportsScale;
    $('visual-scale').title = visuals.supportsScale
      ? 'Rendering resolution; native pixel layout uses original dimensions.'
      : 'This engine uses a fixed surface or custom rendering; resolution overrides are unavailable.';
    $('visual-presentation').disabled = visuals.mode.startsWith('custom:');
    $('visual-backend').disabled = visuals.mode.startsWith('custom:');
    $('visual-scale').value = String(visuals.scale);
    $('visual-backend').value = visuals.backend;
    $('visual-origin').textContent =
      `${definition.category}${definition.caveat ? ' · ' + definition.caveat : ''}`;
    $('palette').disabled = visuals.mode.startsWith('legacy:');
    const settings = visuals.settings[visuals.mode];
    const implementation = definition.presets.find(
      (p) => p.id === settings.preset,
    )?.implementation;
    if (visuals.scope === 'all' && implementation)
      $('visual-origin').textContent +=
        ` · Preset implementation: ${implementation}`;
    $('mode').value = visuals.mode;
    $('visual-label').textContent =
      `${definition.label} · ${definition.presets.find((p) => p.id === settings.preset)?.label || ''}`;
    $('visual-label').title =
      `${definition.category}${definition.caveat ? ' · ' + definition.caveat : ''}`;
    $('preset').replaceChildren(
      ...definition.presets.map((item) => {
        const element = option(item.id, item.label);
        if (item.implementation)
          element.title = `Upstream implementation group: ${item.implementation}`;
        return element;
      }),
    );
    $('preset').value = settings.preset;
    $('sensitivity').value = visuals.sensitivity;
    $('sensitivity-value').value = `${visuals.sensitivity.toFixed(2)}×`;
    $('palette').value = visuals.palette;
    $('effect-settings').replaceChildren(
      ...(definition.controls || []).map((control) => {
        const label = document.createElement('label');
        label.textContent = control.label;
        const value = document.createElement('output');
        value.value = String(settings[control.key]);
        const input = document.createElement('input');
        input.type = 'range';
        input.min = control.min;
        input.max = control.max;
        input.step = control.step;
        input.value = settings[control.key];
        input.setAttribute('aria-label', control.label);
        input.oninput = () => {
          visuals.configure({ [control.key]: Number(input.value) });
          value.value = input.value;
          onChange();
        };
        label.append(value, input);
        return label;
      }),
    );
  }
  const changeMode = (id, preset) => {
    visuals.mode = id;
    if (preset !== undefined) visuals.configure({ preset });
    visuals.dispatchEvent(new Event('selectionchange'));
    refresh();
    onChange();
  };
  $('visual-scope').onchange = () => {
    visuals.setScope($('visual-scope').value);
    onChange();
  };
  $('visual-presentation').onchange = () => {
    visuals.setPresentation($('visual-presentation').value);
    refresh();
    onChange();
  };
  $('visual-pacing').onchange = () => {
    const value = $('visual-pacing').value;
    visuals.setPacing(value === 'wmp' ? value : Number(value));
    onChange();
  };
  $('visual-scale').onchange = () => {
    visuals.setScale(
      $('visual-scale').value === '0.5' ? 0.5 : $('visual-scale').value,
    );
    onChange();
  };
  $('visual-backend').onchange = () => {
    visuals.setBackend($('visual-backend').value);
    onChange();
  };
  visuals.addEventListener('catalogchange', refresh);
  const visualError = (event) =>
    onError(`Visualization failed: ${event.detail}`);
  visuals.addEventListener('visualizationerror', visualError);
  $('mode').onchange = () => changeMode($('mode').value);
  $('preset').onchange = () => {
    visuals.configure({ preset: $('preset').value });
    visuals.dispatchEvent(new Event('selectionchange'));
    refresh();
    onChange();
  };
  $('palette').onchange = () => {
    visuals.palette = $('palette').value;
    visuals.invalidate();
    onChange();
  };
  $('sensitivity').oninput = () => {
    visuals.sensitivity = Number($('sensitivity').value);
    $('sensitivity-value').value = `${visuals.sensitivity.toFixed(2)}×`;
    visuals.invalidate();
    onChange();
  };
  $('visual-reset').onclick = () => {
    visuals.sensitivity = 1;
    visuals.palette = 'ice';
    const currentMode = visuals.mode;
    visuals.settings[currentMode] = undefined;
    visuals.mode = currentMode;
    refresh();
    onChange();
  };
  const navigate = (direction, family = false) => {
    visuals.navigate(direction, family);
    visuals.dispatchEvent(new Event('selectionchange'));
    refresh();
    onChange();
  };
  const navigation = {
    'visual-cycle': [1, true],
    'visual-previous': [-1, true],
    'preset-next': [1, false],
    'preset-previous': [-1, false],
    'family-back': [-1, true],
    'family-forward': [1, true],
    'preset-back': [-1, false],
    'preset-forward': [1, false],
  };
  for (const [id, args] of Object.entries(navigation))
    $(id).onclick = () => navigate(...args);
  let destroyed = false;
  let fullscreenPending = false;
  let idleTimer;
  let previousFocus;
  const settingsHome = document.createComment('Visualization settings home');
  const details = $('visual-settings');
  details.before(settingsHome);
  stage.tabIndex = 0;
  let pointerPosition;
  function wake(event) {
    // Chromium may synthesize stationary hover moves as the canvas changes underneath the pointer.
    if (event?.type === 'pointermove') {
      const position = `${event.screenX},${event.screenY}`;
      if (position === pointerPosition) return;
      pointerPosition = position;
    }
    stage.classList.remove('controls-idle');
    clearTimeout(idleTimer);
    if (document.fullscreenElement === stage)
      idleTimer = setTimeout(() => {
        if (
          !details.open &&
          !menu.opened &&
          !stage
            .querySelector('.visual-overlay')
            .contains(document.activeElement)
        )
          stage.classList.add('controls-idle');
      }, 2500);
  }
  const menu = setupVisualizationMenu(visuals, changeMode, wake);
  const catalogMenu = () => {
    if (menu.opened) menu.refresh();
  };
  visuals.addEventListener('catalogchange', catalogMenu);
  const context = (event) => {
    if (event.target.closest('.visual-overlay, #visual-menu')) return;
    event.preventDefault();
    menu.open();
  };
  stage.addEventListener('contextmenu', context);
  for (const event of ['pointermove', 'pointerdown', 'focusin'])
    stage.addEventListener(event, wake);
  async function toggleFullscreen() {
    if (fullscreenPending || destroyed) return;
    fullscreenPending = true;
    $('fullscreen').disabled = true;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        if (!visuals.viewVisible)
          document.querySelector('[data-view="now"]')?.click();
        previousFocus = document.activeElement;
        await stage.requestFullscreen();
      }
    } catch (error) {
      if (!destroyed)
        onError(`Full screen could not be changed: ${error.message}`);
    } finally {
      fullscreenPending = false;
      if (!destroyed) {
        $('fullscreen').disabled = false;
      }
    }
  }
  function fullscreenChanged() {
    if (destroyed) return;
    const fullscreen = document.fullscreenElement === stage;
    $('fullscreen').textContent = fullscreen
      ? 'Exit full screen (Esc)'
      : 'Full screen';
    $('fullscreen').setAttribute('aria-pressed', String(fullscreen));
    details.open = false;
    menu.close();
    if (fullscreen) {
      stage.querySelector('.visual-overlay').append(details);
      stage.focus({ preventScroll: true });
    } else {
      settingsHome.after(details);
      (previousFocus?.isConnected ? previousFocus : $('fullscreen')).focus({
        preventScroll: true,
      });
    }
    wake();
    visuals.resize();
  }
  const onKey = (event) => {
    if (event.defaultPrevented || event.repeat) return;
    wake();
    if (event.key === 'Escape') {
      if (menu.opened) {
        event.preventDefault();
        menu.close(true);
        return;
      }
      if (document.fullscreenElement === stage) {
        event.preventDefault();
        void toggleFullscreen();
      }
      return;
    }
    if (event.key === 'F11') {
      event.preventDefault();
      void toggleFullscreen();
      return;
    }
    if (
      event.target?.closest?.('input,textarea,select,[contenteditable="true"]')
    )
      return;
    if (
      visuals.viewVisible &&
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      const command = {
        ArrowLeft: [-1, true],
        ArrowRight: [1, true],
        ArrowUp: [-1, false],
        ArrowDown: [1, false],
      }[event.key];
      if (command) {
        event.preventDefault();
        navigate(...command);
      }
    }
    if (
      (event.key === 'ContextMenu' ||
        (event.shiftKey && event.key === 'F10')) &&
      stage.contains(event.target)
    ) {
      event.preventDefault();
      menu.open();
    }
  };
  $('fullscreen').onclick = toggleFullscreen;
  document.addEventListener('fullscreenchange', fullscreenChanged);
  document.addEventListener('keydown', onKey);
  refresh();
  return () => {
    destroyed = true;
    clearTimeout(idleTimer);
    menu.destroy();
    visuals.removeEventListener('catalogchange', catalogMenu);
    stage.removeEventListener('contextmenu', context);
    for (const event of ['pointermove', 'pointerdown', 'focusin'])
      stage.removeEventListener(event, wake);
    settingsHome.after(details);
    settingsHome.remove();
    visuals.removeEventListener('catalogchange', refresh);
    visuals.removeEventListener('visualizationerror', visualError);
    document.removeEventListener('fullscreenchange', fullscreenChanged);
    document.removeEventListener('keydown', onKey);
    for (const id of [
      ...Object.keys(navigation),
      'visual-presentation',
      'visual-pacing',
      'visual-scope',
      'visual-scale',
      'visual-backend',
      'mode',
      'preset',
      'palette',
      'sensitivity',
      'visual-reset',
      'visual-cycle',
      'fullscreen',
    ]) {
      $(id).onclick = null;
      $(id).onchange = null;
      $(id).oninput = null;
    }
    $('effect-settings').replaceChildren();
  };
}
