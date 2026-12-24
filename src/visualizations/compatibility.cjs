// Family availability follows the version table in docs/VISUALIZATIONS.md. Catalog version ranges describe
// different implementations, not an exhaustive list of releases that shipped an unchanged preset.
const BUILTINS = {
  7: ['ambience', 'bars', 'musical', 'particle', 'plenoptic', 'spikes'],
  8: [
    'ambience',
    'bars',
    'battery',
    'musical',
    'particle',
    'plenoptic',
    'spikes',
  ],
  10: [
    'alchemy',
    'ambience',
    'bars',
    'battery',
    'particle',
    'plenoptic',
    'spikes',
  ],
  11: ['alchemy', 'bars', 'battery'],
  12: ['alchemy', 'bars', 'battery'],
  9: [
    'alchemy',
    'ambience',
    'bars',
    'battery',
    'particle',
    'plenoptic',
    'spikes',
  ],
};
const THIRD_PARTY = new Set([
  'goom',
  'googly',
  'corona',
  'ripple',
  'betterbars',
  'clarify',
  'pixeltrip',
  'animator',
  'flashes',
  'celestial',
  'firedancer',
  'analyzed',
  'wm3dspectrum',
  'twistedpixel',
]);
function periodPresets(family, version) {
  const variants = [family.current, ...family.older];
  const base = family.current.items;
  const names = base.map((x) => x.name);
  for (const group of variants)
    if (group.versions[0] <= version && version <= group.versions[1])
      for (const item of group.items)
        if (!names.includes(item.name)) names.push(item.name);
  return names.flatMap((name) => {
    // WMP 7's last Musical Colors preset was WinMe 3D, replaced by Ice Crystals in XP.
    if (
      family.vis === 'musical' &&
      ((version === 7 && name === 'Ice Crystals') ||
        (version !== 7 && name === 'WinMe 3D'))
    )
      return [];
    // Thingus was added in WMP 8 (7's Random chooses the first twelve effects).
    if (family.vis === 'ambience' && version === 7 && name === 'Thingus')
      return [];
    const candidates = variants.filter(
      (g) =>
        g.versions[0] <= version &&
        version <= g.versions[1] &&
        g.items.some((i) => i.name === name),
    );
    candidates.sort(
      (a, b) => a.versions[1] - a.versions[0] - (b.versions[1] - b.versions[0]),
    );
    const item =
      candidates[0]?.items.find((i) => i.name === name) ||
      base.find((i) => i.name === name);
    return item ? [item] : [];
  });
}
function catalogFor(catalog, presets, version, scope = 'period') {
  return catalog.flatMap((family) => {
    const builtin = BUILTINS[version]?.includes(family.vis);
    const bundledElsewhere = Object.values(BUILTINS).some((families) =>
      families.includes(family.vis),
    );
    const optionalPeriod = [family.current, ...family.older].some(
      (g) => g.versions[0] <= version && version <= g.versions[1],
    );
    if (
      (scope === 'period' && !builtin) ||
      (scope === 'extended' && !builtin && !optionalPeriod)
    )
      return [];
    const items =
      scope === 'all'
        ? presets
            .filter((p) => p.vis === family.vis)
            .map((p) => ({ name: p.name, preset: p.preset }))
        : periodPresets(family, version);
    return [
      {
        id: `legacy:${family.vis}`,
        vis: family.vis,
        label: family.group,
        category: builtin
          ? 'Built-in'
          : bundledElsewhere
            ? 'Bundled in other WMP generations'
            : THIRD_PARTY.has(family.vis)
              ? 'Third-party add-on'
              : 'Optional pack',
        caveat:
          family.vis === 'musical' && version === 7
            ? 'Distribution-dependent in WMP 7/7.1'
            : '',
        presets: items.map((p) => {
          const implementation = [family.current, ...family.older].find((g) =>
            g.items.some((i) => i.preset === p.preset),
          );
          return {
            id: String(p.preset),
            label: p.name,
            implementation: implementation?.label,
          };
        }),
      },
    ];
  });
}
module.exports = { BUILTINS, THIRD_PARTY, periodPresets, catalogFor };
