// Optional integration test: launch npm start -- -- --remote-debugging-port=9223 first.
// Uses only Node built-ins and a generated WAV. Never attach to an unrelated browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

async function main() {
  const port = Number(process.env.WMP_TEST_PORT || 9223);
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const target = targets.find(
    (item) =>
      item.type === 'page' && item.title === 'Windows Media Player Reimagined',
  );
  assert.ok(target, 'Launch the player with its debugging port first');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let sequence = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const task = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) task.reject(new Error(JSON.stringify(message.error)));
      else task.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown')
      errors.push(
        message.params.exceptionDetails.exception?.description ||
          message.params.exceptionDetails.text,
      );
    else if (
      message.method === 'Log.entryAdded' &&
      message.params.entry.level === 'error'
    )
      errors.push(message.params.entry.text);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (result.exceptionDetails)
      throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(expression) {
    for (let attempt = 0; attempt < 40; attempt++) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(
      `Timed out: ${expression}; ${JSON.stringify(await evaluate('({ hidden: document.hidden, state: document.visibilityState, frames: window.__test?.frames.size, rect: document.getElementById("visual")?.getBoundingClientRect().toJSON(), audio: window.__test?.audio.map(a=>({paused:a.paused, ended:a.ended, ready:a.readyState})) })'))}`,
    );
  }
  let hook;
  let originalSettings;
  const artifacts = fs.mkdtempSync(
    path.join(os.tmpdir(), 'wmp-visualizations-'),
  );
  try {
    await send('Page.bringToFront');
    // Keep this dedicated test renderer visible even if macOS occludes its window.
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    hook = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
      window.__test = { audio: [], contexts: [], frames: new Set(), disconnected: 0, drawMs: [] };
      const AudioOriginal = window.Audio;
      window.Audio = class extends AudioOriginal { constructor(...args) { super(...args); __test.audio.push(this); } };
      const ContextOriginal = window.AudioContext;
      window.AudioContext = class extends ContextOriginal { constructor(...args) { super(...args); __test.contexts.push(this); } createAnalyser() { const node = super.createAnalyser(); __test.analyser = node; return node; } };
      const raf = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
      window.requestAnimationFrame = callback => { const id = raf(time => { __test.frames.delete(id); const start = performance.now(); callback(time); __test.drawMs.push(performance.now() - start); }); __test.frames.add(id); return id; };
      window.cancelAnimationFrame = id => { __test.frames.delete(id); cancel(id); };
      const Observer = window.ResizeObserver;
      window.ResizeObserver = class extends Observer { disconnect() { __test.disconnected++; super.disconnect(); } };
    `,
    });
    await send('Page.reload');
    await delay(400);
    await until('!!document.getElementById("mode")?.options.length');
    assert.equal(
      await evaluate('document.getElementById("mode").options.length'),
      6,
    );
    originalSettings = await evaluate('localStorage.getItem("wmp8-settings")');
    // 2 seconds of silence followed by a sustained composite tone, entirely local.
    const rate = 22050;
    const samples = rate * 40;
    const wav = Buffer.alloc(44 + samples * 2);
    wav.write('RIFF');
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(rate, 24);
    wav.writeUInt32LE(rate * 2, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(samples * 2, 40);
    for (let i = rate * 2; i < samples; i++)
      wav.writeInt16LE(
        Math.round(
          (Math.sin((i / rate) * 440 * Math.PI * 2) * 0.25 +
            Math.sin((i / rate) * 90 * Math.PI * 2) * 0.3) *
            32767,
        ),
        44 + i * 2,
      );
    await evaluate(
      `(() => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob('${wav.toString('base64')}'), char => char.charCodeAt(0))], 'Milestone 2 test.wav')); document.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })); })()`,
    );
    await until(
      'document.querySelectorAll("#playlist li").length === 1 && __test.audio[0].readyState >= 1',
    );
    await evaluate(
      '__test.audio[0].currentTime = 3; __test.audio[0].loop = true; document.getElementById("play").click()',
    );
    await until('!__test.audio[0].paused && __test.audio[0].currentTime > 3.2');
    const modes = await evaluate(
      '[...document.getElementById("mode").options].map(item => item.value)',
    );
    const frameHash = `(() => { const canvas = document.getElementById('visual'); const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let hash = 0; for (let i = 0; i < data.length; i += 101) hash = (Math.imul(hash, 31) + data[i]) | 0; return hash; })()`;
    for (const mode of modes) {
      await evaluate(
        `document.getElementById('mode').value = '${mode}'; document.getElementById('mode').dispatchEvent(new Event('change'))`,
      );
      const presets = await evaluate(
        '[...document.getElementById("preset").options].map(item => item.value)',
      );
      await evaluate('__test.drawMs.length = 0');
      for (const preset of presets) {
        await evaluate(
          `document.getElementById('preset').value = '${preset}'; document.getElementById('preset').dispatchEvent(new Event('change'))`,
        );
        await send('Page.captureScreenshot', { format: 'png' });
        await until('__test.drawMs.length > 0');
        await delay(220);
        assert.equal(await evaluate('__test.audio[0].paused'), false);
        assert.equal(await evaluate('__test.contexts.length'), 1);
        assert.ok(await evaluate('__test.frames.size <= 1'));
      }
      const sample = await evaluate(
        '({ hidden: document.hidden, rect: document.getElementById("visual").getBoundingClientRect().toJSON(), frames: __test.frames.size, max: Math.max(...__test.drawMs), mean: __test.drawMs.reduce((a,b)=>a+b,0) / __test.drawMs.length })',
      );
      console.log(
        `${mode}: ${presets.length} presets, mean draw ${sample.mean.toFixed(2)} ms, max ${sample.max.toFixed(2)} ms`,
      );
      if (['flow', 'particles', 'geometry', 'tunnel'].includes(mode)) {
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(
          path.join(artifacts, `${mode}.png`),
          Buffer.from(shot.data, 'base64'),
        );
      }
      await evaluate('document.getElementById("play").click()');
      await delay(100);
      const pausedHash = await evaluate(frameHash);
      await delay(100);
      assert.equal(await evaluate(frameHash), pausedHash);
      assert.equal(await evaluate('__test.frames.size'), 0);
      await evaluate('document.getElementById("play").click()');
    }
    await evaluate(
      'document.getElementById("sensitivity").value = 1.75; document.getElementById("sensitivity").dispatchEvent(new Event("input")); document.getElementById("palette").value = "ember"; document.getElementById("palette").dispatchEvent(new Event("change")); document.querySelector("#effect-settings input").value = 9; document.querySelector("#effect-settings input").dispatchEvent(new Event("input"))',
    );
    await evaluate('document.querySelector("[data-view=library]").click()');
    await delay(150);
    assert.equal(await evaluate('__test.frames.size'), 0);
    assert.equal(await evaluate('__test.audio[0].paused'), false);
    await evaluate('document.querySelector("[data-view=now]").click()');
    await until('__test.frames.size === 1');
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await evaluate('document.getElementById("fullscreen").click()');
    await until(
      'document.fullscreenElement?.id === "visual-stage" && !document.getElementById("fullscreen").disabled',
    );
    assert.equal(await evaluate('__test.audio[0].paused'), false);
    await evaluate('document.getElementById("visual-cycle").click()');
    assert.equal(await evaluate('__test.contexts.length'), 1);
    await evaluate('document.getElementById("fullscreen").click()');
    await until(
      '!document.fullscreenElement && !document.getElementById("fullscreen").disabled',
    );
    await evaluate('document.getElementById("fullscreen").click()');
    await until(
      '!!document.fullscreenElement && !document.getElementById("fullscreen").disabled',
    );
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
    });
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
    });
    await until(
      '!document.fullscreenElement && !document.getElementById("fullscreen").disabled',
    );
    await send('Emulation.setDeviceMetricsOverride', {
      width: 760,
      height: 560,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await delay(200);
    assert.equal(await evaluate('document.documentElement.scrollWidth'), 760);
    assert.equal(await evaluate('document.documentElement.scrollHeight'), 560);
    await evaluate('document.getElementById("visual-settings").open = true');
    assert.ok(
      await evaluate(
        'document.querySelector(".settings-panel").getBoundingClientRect().top >= 0',
      ),
    );
    await send('Emulation.clearDeviceMetricsOverride');
    await evaluate('__test.audio[0].currentTime = .1');
    await delay(500);
    const silence = await evaluate(
      '(() => { const a = new Uint8Array(__test.analyser.fftSize); __test.analyser.getByteTimeDomainData(a); return Math.max(...a) - Math.min(...a); })()',
    );
    assert.equal(silence, 0);
    const before = await evaluate(
      'JSON.parse(localStorage.getItem("wmp8-settings")).visualization',
    );
    await evaluate('window.dispatchEvent(new Event("beforeunload"))');
    await until('__test.contexts[0].state === "closed"');
    assert.equal(await evaluate('__test.frames.size'), 0);
    assert.equal(await evaluate('__test.disconnected'), 1);
    await send('Page.reload');
    await delay(400);
    await until('!!document.getElementById("mode")?.options.length');
    assert.equal(
      await evaluate('document.getElementById("mode").value'),
      before.mode,
    );
    assert.equal(
      await evaluate('Number(document.getElementById("sensitivity").value)'),
      1.75,
    );
    assert.equal(
      await evaluate('document.getElementById("palette").value'),
      'ember',
    );
    assert.deepEqual(errors, []);
    console.log(
      'PASS: switching, all presets, pause, silence, shared audio context, settings, hidden view, resizing, full-screen button/Escape, cleanup and persistence.',
    );
    console.log(`Screenshots: ${artifacts}`);
  } finally {
    if (originalSettings !== undefined)
      await evaluate(
        originalSettings === null
          ? 'localStorage.removeItem("wmp8-settings")'
          : `localStorage.setItem('wmp8-settings', ${JSON.stringify(originalSettings)})`,
      );
    if (hook)
      await send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    await send('Page.reload');
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    socket.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
