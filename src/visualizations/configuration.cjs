const { normalizeSettings } = require('./registry.cjs');
const MAX_BYTES = 65536;
const choices = {
  scope: ['period', 'extended', 'all'],
  scale: ['original', 'auto', 0.5],
  presentation: ['native', 'aspect', 'stretch'],
  pacing: ['wmp', 15, 30, 60],
  backend: ['auto', '2d'],
  palette: ['ice', 'ember', 'aurora', 'acid'],
};
const defaults = {
  scope: 'period',
  scale: 'original',
  presentation: 'stretch',
  pacing: 'wmp',
  backend: 'auto',
  palette: 'ice',
  sensitivity: 1,
  background: '#000000',
  mode: 'legacy:bars',
  settings: {},
};
function validateConfiguration(input, catalog) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Expected a configuration object');
  const allowed = new Set(Object.keys(defaults));
  for (const key of Object.keys(input))
    if (!allowed.has(key))
      throw new Error(`Unknown configuration field: ${key}`);
  const result = { ...defaults, ...input, settings: {} };
  for (const [key, values] of Object.entries(choices))
    if (!values.includes(result[key])) throw new Error(`Invalid ${key}`);
  if (
    !Number.isFinite(result.sensitivity) ||
    result.sensitivity < 0.25 ||
    result.sensitivity > 3
  )
    throw new Error('Invalid sensitivity');
  if (
    typeof result.background !== 'string' ||
    !/^#[0-9a-f]{6}$/i.test(result.background)
  )
    throw new Error('Invalid background');
  const definitions = catalog(result.scope);
  if (!definitions.some((d) => d.id === result.mode))
    throw new Error('Visualization is unavailable in this catalog');
  const settings = input.settings === undefined ? {} : input.settings;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings))
    throw new Error('Invalid settings');
  for (const [id, value] of Object.entries(settings)) {
    const definition = definitions.find((d) => d.id === id);
    // A configuration contains only selections available in its selected catalog.
    if (!definition) throw new Error(`Unavailable visualization: ${id}`);
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('Invalid effect settings');
    for (const [key, item] of Object.entries(value)) {
      if (key === 'preset') {
        if (!definition.presets.some((p) => p.id === item))
          throw new Error(`Invalid preset for ${id}`);
      } else {
        const control = definition.controls?.find((c) => c.key === key);
        if (
          !control ||
          !Number.isFinite(item) ||
          item < control.min ||
          item > control.max
        )
          throw new Error(`Invalid effect control: ${key}`);
      }
    }
    result.settings[id] = normalizeSettings(definition, value);
  }
  return result;
}
function parseConfiguration(text, catalog) {
  if (
    typeof text !== 'string' ||
    new TextEncoder().encode(text).length > MAX_BYTES
  )
    throw new Error('Configuration exceeds 64 KiB');
  const data = JSON.parse(text);
  if (
    data?.format !== 'wmp-reimagined-visualization' ||
    data.version !== 1 ||
    Object.keys(data).some(
      (k) => !['format', 'version', 'configuration'].includes(k),
    )
  )
    throw new Error('Unsupported preset file');
  return validateConfiguration(data.configuration, catalog);
}
function exportConfiguration(configuration, catalog) {
  return JSON.stringify(
    {
      format: 'wmp-reimagined-visualization',
      version: 1,
      configuration: validateConfiguration(configuration, catalog),
    },
    null,
    2,
  );
}
module.exports = {
  MAX_BYTES,
  defaults,
  validateConfiguration,
  parseConfiguration,
  exportConfiguration,
};
