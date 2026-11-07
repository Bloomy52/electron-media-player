const palettes = Object.freeze({
  ice: {
    label: 'Ice blue',
    colors: ['#265fe5', '#34b9f2', '#b9ffeb'],
    background: '#020816',
  },
  ember: {
    label: 'Ember',
    colors: ['#a72be5', '#ff5c36', '#ffe592'],
    background: '#110514',
  },
  aurora: {
    label: 'Aurora',
    colors: ['#4257f5', '#e864ff', '#56f9bd'],
    background: '#070419',
  },
  acid: {
    label: 'Electric lime',
    colors: ['#008dae', '#8efc32', '#fff8a2'],
    background: '#03100d',
  },
});
class VisualizationRegistry {
  effects = new Map();
  register(definition) {
    if (
      !definition.id ||
      this.effects.has(definition.id) ||
      typeof definition.create !== 'function' ||
      !definition.presets?.length
    )
      throw new Error('Invalid or duplicate visualization registration');
    this.effects.set(definition.id, definition);
    return this;
  }
  get(id) {
    return this.effects.get(id);
  }
  list() {
    return [...this.effects.values()];
  }
}
function normalizeSettings(definition, values = {}) {
  const source = values && typeof values === 'object' ? values : {};
  const result = {
    preset: definition.presets.some((p) => p.id === source.preset)
      ? source.preset
      : definition.presets[0].id,
  };
  for (const control of definition.controls || []) {
    const value = source[control.key];
    result[control.key] = Number.isFinite(value)
      ? Math.min(control.max, Math.max(control.min, value))
      : control.default;
  }
  return result;
}
module.exports = { palettes, VisualizationRegistry, normalizeSettings };
