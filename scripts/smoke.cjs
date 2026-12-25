// Runs smoke checks against the packaged app without disturbing you: each check gets
// a fresh profile and a player that is invisible, muted and never takes focus.
//   npm run smoke                          every check
//   npm run smoke -- about window-frame    only these
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const standard = [
  'interfaces',
  'generations',
  'generation-presets',
  'player-menus',
  'menu-interaction',
  'window-frame',
  'about',
  'formats',
  'loops',
  'loops-policy',
  'visualization-refinement',
  'legacy-visualizations',
];
const library = ['library', 'library-scale'];
// These drive the main process, which the packaged app doesn't allow.
const development = [
  'click-through',
  ...(process.platform === 'darwin' ? ['native-about'] : []),
];
const root = path.join(__dirname, '..');
const port = process.env.WMP_TEST_PORT || '9223';
const mainPort = process.env.WMP_MAIN_TEST_PORT || '9230';
// Longer than any check takes, so only one that has stopped responding reaches it.
const deadline = 5 * 60 * 1000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function packagedApp() {
  const out = path.join(root, 'out');
  const folder = fs
    .readdirSync(out, { withFileTypes: true })
    .find(
      (entry) =>
        entry.isDirectory() &&
        entry.name.endsWith(`-${process.platform}-${process.arch}`),
    );
  if (!folder) throw new Error('no build for this computer');
  const base = path.join(out, folder.name);
  if (process.platform !== 'darwin') {
    const name = fs
      .readdirSync(base)
      .find((file) => /^electron.media.player(\.exe)?$/i.test(file));
    return {
      executable: path.join(base, name),
      archive: path.join(base, 'resources', 'app.asar'),
    };
  }
  const contents = path.join(base, 'Electron Media Player.app', 'Contents');
  return {
    executable: path.join(contents, 'MacOS', 'Electron Media Player'),
    archive: path.join(contents, 'Resources', 'app.asar'),
  };
}
async function answering(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}
async function ready() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      if (pages.some((page) => page.title === 'Electron Media Player')) return;
    } catch {
      // The player is still starting.
    }
    await wait(250);
  }
  throw new Error('The player did not start');
}
async function run(name, app) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-smoke-'));
  const args = [];
  let command = app.executable;
  if (development.includes(name)) {
    command = require('electron');
    args.push(`--inspect=${mainPort}`, app.archive);
  }
  if (library.includes(name))
    spawnSync(
      process.execPath,
      [path.join(__dirname, 'library-fixtures.mjs'), folder],
      { stdio: 'ignore' },
    );
  const player = spawn(
    command,
    [
      ...args,
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${path.join(folder, 'profile')}`,
      '--quiet-window',
    ],
    {
      stdio: 'ignore',
      // Development Electron then loads the page the way the packaged app does.
      env: { ...process.env, ELECTRON_FORCE_IS_PACKAGED: 'true' },
    },
  );
  const closed = new Promise((resolve) => player.once('exit', resolve));
  const script = path.join(__dirname, `${name}-smoke.cjs`);
  try {
    await ready();
    await wait(700);
    const check = spawn(
      process.execPath,
      [script, ...(library.includes(name) ? [folder] : [])],
      {
        env: {
          ...process.env,
          WMP_TEST_PORT: port,
          WMP_MAIN_TEST_PORT: mainPort,
        },
      },
    );
    let output = '';
    for (const stream of [check.stdout, check.stderr])
      stream.on('data', (data) => (output += data));
    const timer = setTimeout(() => {
      output += `\nStopped after ${deadline / 60000} minutes without finishing`;
      check.kill('SIGKILL');
    }, deadline);
    const code = await new Promise((resolve) => check.once('close', resolve));
    clearTimeout(timer);
    return { passed: code === 0, output };
  } catch (error) {
    return { passed: false, output: error.message };
  } finally {
    player.kill();
    // A player that has stopped responding may ignore the polite request.
    const force = setTimeout(() => player.kill('SIGKILL'), 10000);
    await closed;
    clearTimeout(force);
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}
async function main() {
  const names = process.argv
    .slice(2)
    .map((name) => name.replace(/(-smoke)?(\.cjs)?$/, ''));
  const known = [...standard, ...library, ...development];
  const unknown = names.filter((name) => !known.includes(name));
  if (unknown.length)
    throw new Error(
      `Unknown check: ${unknown.join(', ')}. Choose from: ${known.join(', ')}`,
    );
  if (await answering(`http://127.0.0.1:${port}/json`))
    throw new Error(
      `Port ${port} is in use. Close that player or set WMP_TEST_PORT.`,
    );
  let app;
  try {
    app = packagedApp();
  } catch (error) {
    throw new Error(`Run npm run package first (${error.message}).`, {
      cause: error,
    });
  }
  const chosen = names.length ? names : known;
  if (chosen.some((name) => name.startsWith('loops')))
    spawnSync(process.execPath, [path.join(__dirname, 'loop-fixtures.mjs')], {
      cwd: root,
      stdio: 'ignore',
    });
  if (
    chosen.some((name) => development.includes(name)) &&
    (await answering(`http://127.0.0.1:${mainPort}/json/version`))
  )
    throw new Error(
      `Port ${mainPort} is in use. Close that process or set WMP_MAIN_TEST_PORT.`,
    );
  let failures = 0;
  for (const name of chosen) {
    const { passed, output } = await run(name, app);
    console.log(`${passed ? 'pass' : 'FAIL'}  ${name}`);
    if (!passed) {
      failures++;
      console.log(output.trim().split('\n').slice(-25).join('\n'));
    }
  }
  if (failures) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
