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
    $('visual-scale').value = String(visuals.scale);
    $('visual-backend').value = visuals.backend;
    $('visual-origin').textContent =
      `${definition.category}${definition.caveat ? ' · ' + definition.caveat : ''}`;
    $('palette').disabled = visuals.mode.startsWith('legacy:');
    const settings = visuals.settings[visuals.mode];
    $('mode').value = visuals.mode;
    $('visual-label').textContent = definition.label;
    $('preset').replaceChildren(
      ...definition.presets.map((item) => option(item.id, item.label)),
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
  const changeMode = (id) => {
    visuals.mode = id;
    refresh();
    onChange();
  };
  $('visual-scope').onchange = () => {
    visuals.setScope($('visual-scope').value);
    onChange();
  };
  $('visual-scale').onchange = () => {
    visuals.scale =
      $('visual-scale').value === '0.5' ? 0.5 : $('visual-scale').value;
    visuals.legacy?.setScale(visuals.scale);
    visuals.invalidate();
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
  $('visual-cycle').onclick = () => {
    const modes = registry.list();
    changeMode(
      modes[
        (modes.findIndex((item) => item.id === visuals.mode) + 1) % modes.length
      ].id,
    );
  };
  let destroyed = false;
  let fullscreenPending = false;
  async function toggleFullscreen() {
    if (fullscreenPending || destroyed) return;
    fullscreenPending = true;
    $('fullscreen').disabled = true;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch (error) {
      if (!destroyed)
        onError(`Full screen could not be changed: ${error.message}`);
    } finally {
      fullscreenPending = false;
      if (!destroyed) {
        $('fullscreen').disabled = false;
        $('fullscreen').focus({ preventScroll: true });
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
    $('visual-cycle').hidden = !fullscreen;
    $('visual-settings').open = false;
    visuals.resize();
    $('fullscreen').focus({ preventScroll: true });
  }
  const onKey = (event) => {
    if (event.key === 'Escape' && document.fullscreenElement === stage) {
      event.preventDefault();
      void toggleFullscreen();
    }
  };
  $('fullscreen').onclick = toggleFullscreen;
  document.addEventListener('fullscreenchange', fullscreenChanged);
  document.addEventListener('keydown', onKey);
  refresh();
  return () => {
    destroyed = true;
    visuals.removeEventListener('catalogchange', refresh);
    visuals.removeEventListener('visualizationerror', visualError);
    document.removeEventListener('fullscreenchange', fullscreenChanged);
    document.removeEventListener('keydown', onKey);
    for (const id of [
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
