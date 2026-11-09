import { normalizeSettings } from './registry.cjs';
import {
  MAX_BYTES,
  defaults,
  parseConfiguration,
  exportConfiguration,
} from './configuration.cjs';
export function setupStudio(visuals, onChange, prepare, status) {
  const dialog = document.createElement('dialog');
  dialog.className = 'studio';
  dialog.id = 'visualization-studio';
  dialog.setAttribute('aria-label', 'Visualization Studio');
  dialog.innerHTML = `<button id="studio-close-top" class="studio-close-top">Close Studio</button><h2>Visualization Studio</h2><div class="studio-actions"><button data-studio-command="play">Play / Pause</button><button data-studio-command="previous">Previous</button><button data-studio-command="next">Next</button></div><p>Live preview uses your playing music. Changes apply immediately.</p>
  <p id="studio-behavior" role="status"></p><div class="studio-actions">
  <label>Host background <input id="studio-background" type="color" aria-label="Preview background"></label>
  <span>Background surrounds the rendered picture; effect backgrounds remain original.</span></div>
  <div id="studio-preview"></div><div class="studio-actions">
  <label>Configuration name <input id="studio-name" maxlength="60" value="My visualization"></label>
  <button id="studio-save">Save configuration</button><select id="studio-saved" aria-label="Saved configurations"></select>
  <button id="studio-load">Load</button><button id="studio-export">Export JSON…</button>
  <label>Import JSON <input id="studio-import" type="file" accept=".json,application/json"></label>
  <button id="studio-reset">Restore Studio defaults</button><button id="studio-close">Close Studio</button></div>
  <p id="studio-message" role="status"></p>`;
  document.body.append(dialog);
  dialog.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    document.body.classList.remove('dragging');
  });
  dialog.addEventListener('click', (event) => {
    const command = event.target.closest('[data-studio-command]')?.dataset
      .studioCommand;
    if (command) document.getElementById(command).click();
  });
  const $ = (id) => dialog.querySelector(`#${id}`);
  const catalog = (scope) => visuals.definitionsFor(scope);
  const snapshot = () => {
    const configuration = visuals.serialize();
    const ids = new Set(catalog(configuration.scope).map((d) => d.id));
    configuration.settings = Object.fromEntries(
      Object.entries(configuration.settings)
        .filter(([id]) => ids.has(id))
        .map(([id, value]) => [
          id,
          normalizeSettings(
            catalog(configuration.scope).find((d) => d.id === id),
            value,
          ),
        ]),
    );
    return configuration;
  };
  let saved = {};
  try {
    const data = JSON.parse(
      localStorage.getItem('wmp-studio-configurations') || '{}',
    );
    if (data && typeof data === 'object' && !Array.isArray(data))
      saved = Object.fromEntries(
        Object.entries(data)
          .filter(
            ([name, value]) => name.length <= 60 && typeof value === 'string',
          )
          .slice(0, 30),
      );
  } catch {
    status('Saved Studio configurations were unreadable.', true);
  }
  const refreshSaved = () => {
    $('studio-saved').replaceChildren(
      ...Object.keys(saved).map((name) => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        return option;
      }),
    );
  };
  const refresh = () => {
    $('studio-background').value = visuals.background;
    $('studio-background').disabled =
      visuals.mode.startsWith('custom:') || visuals.presentation === 'stretch';
    $('studio-background').title =
      'Choose native pixels or aspect ratio to reveal the host background. Custom effects use their palette background.';
    $('studio-behavior').textContent =
      visuals.mode.startsWith('legacy:') &&
      visuals.pacing === 'wmp' &&
      visuals.scale === 'original' &&
      visuals.presentation === 'stretch' &&
      visuals.sensitivity === 1 &&
      visuals.background === '#000000'
        ? 'Authentic host mode: historical timer, original dimensions and audio gain.'
        : 'Customized host mode: layout, timing, background or audio gain overrides historical defaults. Rendering algorithms are unchanged.';
  };
  const message = (text) => {
    $('studio-message').textContent = text;
  };
  const attempt = (action) => {
    try {
      action();
    } catch (error) {
      message(error.message);
    }
  };
  const apply = (configuration) => {
    visuals.restore(configuration);
    visuals.dispatchEvent(new Event('catalogchange'));
    visuals.dispatchEvent(new Event('selectionchange'));
    onChange();
    refresh();
    message('Configuration applied.');
  };
  const stage = document.getElementById('visual-stage');
  const toolbar = document.querySelector('.visual-toolbar');
  let homes;
  let settingsWereOpen;
  function close() {
    if (!homes) return;
    document.getElementById('visual-settings').open = settingsWereOpen;
    homes[0].replaceWith(stage);
    homes[1].replaceWith(toolbar);
    homes = null;
    dialog.close();
    onChange();
    visuals.resize();
  }
  function open() {
    if (dialog.open) return;
    prepare();
    homes = [
      document.createComment('Studio preview home'),
      document.createComment('Studio controls home'),
    ];
    stage.before(homes[0]);
    toolbar.before(homes[1]);
    $('studio-preview').append(stage, toolbar);
    settingsWereOpen = document.getElementById('visual-settings').open;
    document.getElementById('visual-settings').open = true;
    dialog.showModal();
    visuals.setViewVisible(true);
    visuals.resize();
    refresh();
  }
  $('studio-close').onclick = close;
  $('studio-close-top').onclick = close;
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('input', refresh);
  dialog.addEventListener('change', refresh);
  visuals.addEventListener('catalogchange', refresh);
  $('studio-background').oninput = () => {
    visuals.setBackground($('studio-background').value);
    onChange();
    refresh();
  };
  $('studio-save').onclick = () =>
    attempt(() => {
      const name = $('studio-name').value.trim();
      if (!name || name.length > 60)
        throw new Error('Enter a name of 1–60 characters.');
      if (!Object.hasOwn(saved, name) && Object.keys(saved).length >= 30)
        throw new Error(
          'Up to 30 configurations can be saved. Reuse a name to replace one.',
        );
      const next = Object.fromEntries([
        ...Object.entries(saved).filter(([key]) => key !== name),
        [name, exportConfiguration(snapshot(), catalog)],
      ]);
      localStorage.setItem('wmp-studio-configurations', JSON.stringify(next));
      saved = next;
      refreshSaved();
      $('studio-saved').value = name;
      message('Configuration saved.');
    });
  $('studio-load').onclick = () =>
    attempt(() =>
      apply(parseConfiguration(saved[$('studio-saved').value], catalog)),
    );
  $('studio-reset').onclick = () => apply({ ...defaults, settings: {} });
  $('studio-export').onclick = () =>
    attempt(() => {
      const url = URL.createObjectURL(
        new Blob([exportConfiguration(snapshot(), catalog)], {
          type: 'application/json',
        }),
      );
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'wmp-visualization.json';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      message('Configuration exported.');
    });
  $('studio-import').onchange = async () => {
    try {
      const file = $('studio-import').files[0];
      if (!file) return;
      if (file.size > MAX_BYTES)
        throw new Error('Configuration exceeds 64 KiB');
      const configuration = parseConfiguration(await file.text(), catalog);
      apply(configuration);
    } catch (error) {
      message(`Import rejected: ${error.message}`);
    } finally {
      $('studio-import').value = '';
    }
  };
  refreshSaved();
  return {
    open,
    close,
    destroy() {
      close();
      visuals.removeEventListener('catalogchange', refresh);
      dialog.remove();
    },
  };
}
