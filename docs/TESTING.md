# Testing

## Unit Tests and Linting

```bash
npm test
npm run lint
```

`npm test` runs the Node test suites in `tests/`. `npm run lint` runs oxlint and checks formatting with oxfmt (`npm run lint:fix` fixes what it can).

## Integration Tests

The scripts in `scripts/` take control of a running copy of the player through the Chrome DevTools Protocol. They load music, click through every interface, and save screenshots and reports to a temporary folder.

> [!WARNING]
> These tests change the library, queue, and playlists of whatever profile they run against. **Always** start the player with its own `--user-data-dir`, and never point it at the profile you actually listen to music with.

### Test Music

No music comes with this repo, so the tests run on music from your own library. Copy a few songs into a `test_music/` folder at the root of the repo. That folder is git-ignored, so nothing in it gets committed or packaged.

The scripts don't care what your songs are called. They pick what they need from `test_music/` by type:

- **A WAV with an embedded loop** (a `smpl` chunk). This is the main song for most of the tests, including the loop tests. The first WAV (alphabetically) with a valid loop gets used. Use at least 10 seconds for `interfaces-smoke.cjs`, 23 seconds for the library fixtures, and 30 seconds for `generations-smoke.cjs`.
- **A WMA**, for the WASM decoder and the stress test. Use at least 30 seconds for `generations-smoke.cjs`. The stress test plays for up to 2 minutes and needs at least 10 seconds of measured playback after setup.
- **An M4A with embedded album art**, for the artwork tests. The first M4A that has art gets used.
- Anything else you want the format check to try. It plays every song in the folder.

If a script can't find what it needs, it tells you what to add. Want a specific song instead of the first match? Use the variables below.

Need to do some looping or conversions? Use [Audio Lab](https://bloomy52.github.io/audio-lab/) to add looping points or convert between formats! It runs in your browser so your data stays private.

### Running Them

Build the app, then run every check or just the ones you name:

```bash
npm run package
npm run smoke
npm run smoke -- about window-frame
```

You can keep working while they run. Each check starts its own player with a fresh profile, and that player's window is invisible, muted, never takes focus and ignores your mouse. It closes when the check ends.

To watch a check instead, start a player yourself and run the script next to it. Close the player before starting the next script.

```bash
npm start -- -- --remote-debugging-port=9223 --user-data-dir="$(mktemp -d)"
node scripts/interfaces-smoke.cjs
```

On Windows, run this PowerShell command each time to create a new profile path.

```powershell
$profilePath = Join-Path $env:TEMP ("wmp-regression-" + [guid]::NewGuid())
npm start -- -- --remote-debugging-port=9223 --user-data-dir="$profilePath"
```

Adding `--quiet-window` to either command gives you the invisible player. It only works together with `--remote-debugging-port`.

| What it checks       | Scripts                                                                                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interfaces and menus | `interfaces-smoke.cjs`, `generations-smoke.cjs`, `generation-presets-smoke.cjs`, `player-menus-smoke.cjs`, `menu-interaction-smoke.cjs`, `window-frame-smoke.cjs`, `click-through-smoke.cjs`, `about-smoke.cjs` |
| Formats and decoding | `formats-smoke.cjs`, `audio-failures.cjs`, `audio-stress.cjs`                                                                                                                                                   |
| Embedded loops       | `loops-smoke.cjs`, `loops-policy-smoke.cjs`, `loops-local-smoke.cjs`                                                                                                                                            |
| Visualizations       | `visualization-refinement-smoke.cjs`, `legacy-visualizations-smoke.cjs`                                                                                                                                         |

`npm run smoke` makes the loop fixtures for you. By hand, run `node scripts/loop-fixtures.mjs` before the loop and loop-policy smoke tests. The local loop smoke test reads the WAV from your test music and prints the path to its report.

`npm run smoke` doesn't include `audio-failures.cjs`, `audio-stress.cjs` or `loops-local-smoke.cjs`; run those by hand.

### Library at Scale

`npm run smoke -- library library-scale` does all of this for you. By hand, this one makes its own fixtures from your test music and uses its own profile on port 9225:

```bash
export TEST_ROOT="$(mktemp -d)"
node scripts/library-fixtures.mjs "$TEST_ROOT"
npm start -- -- --remote-debugging-port=9225 --user-data-dir="$TEST_ROOT/profile"
# In another terminal with the same TEST_ROOT, one at a time:
WMP_TEST_PORT=9225 node scripts/library-smoke.cjs "$TEST_ROOT"
WMP_TEST_PORT=9225 node scripts/library-scale-smoke.cjs "$TEST_ROOT"
```

On Windows (PowerShell):

```powershell
$env:TEST_ROOT = "$env:TEMP\wmp-library-check"
node scripts/library-fixtures.mjs $env:TEST_ROOT
npm start -- -- --remote-debugging-port=9225 --user-data-dir="$env:TEST_ROOT\profile"
# In another terminal with the same TEST_ROOT, one at a time:
$env:WMP_TEST_PORT = 9225
node scripts/library-smoke.cjs $env:TEST_ROOT
node scripts/library-scale-smoke.cjs $env:TEST_ROOT
```

The scale check adds 1,000 tiny WAV files, makes sure the app stays responsive while it scans, and tests cancelling and resuming a scan.

### Other Scripts

- `generate-format-fixtures.mjs` turns one of your songs into a set of temporary files in other formats (including a 20-minute WMA and a 99 MB WAV) and prints where it put them.
- `audit-ffmpeg.mjs` checks the bundled FFmpeg core's hashes, version, configuration and licenses.

## Environment Variables

| Variable             | What it does                                                                        |
| -------------------- | ----------------------------------------------------------------------------------- |
| `WMP_TEST_WAV`       | The looping WAV to use instead of the first one found                               |
| `WMP_TEST_WMA`       | The WMA to use instead of the first one found                                       |
| `WMP_TEST_M4A`       | The M4A (with album art) to use instead of the first one found                      |
| `WMP_TEST_MUSIC`     | Play a specific song in the interface, stress, and visualization performance checks |
| `WMP_TEST_MUSIC_DIR` | Use a different folder instead of `test_music/`                                     |
| `WMP_TEST_PORT`      | Change the remote debugging port (default `9223`)                                   |
| `WMP_FORCE_WASM=1`   | Force the WASM decoder even for formats Chromium can play                           |
| `WMP_STRESS_SECONDS` | Change how long the stress test plays (default 120 seconds)                         |

## Still Manual

These tests check that the audio is actually there, not that it sounds right. Listening to it is still on you. So are the native file pickers, physical media keys, and sessions that run for hours.
