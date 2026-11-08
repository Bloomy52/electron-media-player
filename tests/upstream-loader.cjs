const { registerHooks } = require('node:module');
const fs = require('node:fs');
const { fileURLToPath } = require('node:url');
const ts = require('typescript');
const vendor = '/vendor/wmp-legacy-visualizers/';
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!context.parentURL?.includes(vendor) || !specifier.startsWith('.'))
        throw error;
      for (const suffix of ['.ts', '/index.ts']) {
        try {
          return nextResolve(specifier + suffix, context);
        } catch {}
      }
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (url.includes(vendor) && url.endsWith('?raw'))
      return {
        format: 'module',
        shortCircuit: true,
        source:
          'export default ' +
          JSON.stringify(fs.readFileSync(fileURLToPath(new URL(url)), 'utf8')),
      };
    if (url.includes(vendor) && url.endsWith('.ts'))
      return {
        format: 'module',
        shortCircuit: true,
        source: ts.transpileModule(
          fs.readFileSync(fileURLToPath(url), 'utf8'),
          {
            compilerOptions: {
              target: ts.ScriptTarget.ES2022,
              module: ts.ModuleKind.ESNext,
            },
          },
        ).outputText,
      };
    return nextLoad(url, context);
  },
});
