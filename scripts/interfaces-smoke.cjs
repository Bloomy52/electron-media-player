// Dedicated Electron session only. Uses local music from test_music/ (see test-music.cjs).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const music = require('./test-music.cjs');
async function main() {
  const fixture = process.env.WMP_TEST_MUSIC
    ? path.resolve(process.env.WMP_TEST_MUSIC)
    : (await music.loopWav()).file;
  assert.ok(fs.existsSync(fixture), `Missing local music fixture: ${fixture}`);
  const targets = await (
    await fetch(
      `http://127.0.0.1:${Number(process.env.WMP_TEST_PORT || 9223)}/json`,
    )
  ).json();
  const target = targets.find(
    (item) => item.type === 'page' && item.title === 'Electron Media Player',
  );
  assert.ok(
    target,
    'Start the dedicated player with --remote-debugging-port=9223',
  );
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let sequence = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (event) => {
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
      ws.send(JSON.stringify({ id, method, params }));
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
  const until = async (expression) => {
    for (let n = 0; n < 50; n++) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(`Timed out: ${expression}`);
  };
  const artifacts = fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-interfaces-'));
  const copies = [0, 1, 2].map((index) => {
    const file = path.join(
      artifacts,
      `sample-${index}${path.extname(fixture)}`,
    );
    fs.copyFileSync(fixture, file);
    return file;
  });
  let hook;
  let original;
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.bringToFront');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    original = await evaluate('localStorage.getItem("wmp8-settings")');
    hook = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__test = { audio: [], contexts: [], events: [], frames: new Set() }; const AudioOriginal = window.Audio; window.Audio = class extends AudioOriginal { constructor(...args) { super(...args); __test.audio.push(this); for (const name of ['pause','play','emptied','loadstart']) this.addEventListener(name,()=>__test.events.push(name)); } }; const ContextOriginal=window.AudioContext; window.AudioContext=class extends ContextOriginal { constructor(...args) { super(...args); __test.contexts.push(this); } createGain() { const gain=super.createGain(); __test.gain ||= gain; return gain; } createAnalyser() { const node=super.createAnalyser(); __test.analyser=node; return node; } }; const raf=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window); window.requestAnimationFrame=callback=>{const id=raf(t=>{__test.frames.delete(id);callback(t)});__test.frames.add(id);return id};window.cancelAnimationFrame=id=>{__test.frames.delete(id);cancel(id)};`,
    });
    await send('Page.reload');
    await delay(400);
    await until('!!document.getElementById("generation") && !!window.__test');
    await evaluate(
      `(() => { const input=document.createElement('input');input.id='test-music-input';input.type='file';input.multiple=true;input.hidden=true;input.onchange=()=>{const transfer=new DataTransfer();for(const file of input.files)transfer.items.add(file);document.dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}));};document.body.append(input); })()`,
    );
    const doc = await send('DOM.getDocument');
    const input = await send('DOM.querySelector', {
      nodeId: doc.root.nodeId,
      selector: '#test-music-input',
    });
    await send('DOM.setFileInputFiles', {
      nodeId: input.nodeId,
      files: copies,
    });
    await until(
      'document.querySelectorAll("#playlist li").length===3 && __test.audio[0].readyState>=1',
    );
    // The playing pass has 2.7s of fixed delays plus screenshots and CDP work.
    const minimumSeconds = 10;
    const duration = await evaluate('__test.audio[0].duration');
    assert.ok(
      Number.isFinite(duration) && duration >= minimumSeconds,
      `The interface smoke test needs at least ${minimumSeconds} seconds of native audio: ${fixture}`,
    );
    await evaluate('document.getElementById("play").click()');
    await until('!__test.audio[0].paused && __test.audio[0].currentTime>.3');
    await evaluate(
      '__test.audio[0].currentTime=Math.min(30,__test.audio[0].duration*.25);document.getElementById("volume").value=37;document.getElementById("volume").dispatchEvent(new Event("input",{bubbles:true}));document.getElementById("visual-scope").value="all";document.getElementById("visual-scope").dispatchEvent(new Event("change"));document.getElementById("mode").value="custom:flow";document.getElementById("mode").dispatchEvent(new Event("change",{bubbles:true}));__test.canvas=document.getElementById("visual");__test.source=__test.audio[0].src',
    );
    await delay(300);
    assert.ok(
      (await evaluate(
        '(()=>{const a=new Uint8Array(__test.analyser.frequencyBinCount);__test.analyser.getByteFrequencyData(a);return Math.max(...a)})()',
      )) > 0,
    );
    const modes = await evaluate(
      '[...document.getElementById("generation").options].map(item=>item.value)',
    );
    const choose = async (id) => {
      await evaluate(
        `document.getElementById('generation').focus();document.getElementById('generation').value='${id}';document.getElementById('generation').dispatchEvent(new Event('change'))`,
      );
      await delay(200);
      assert.equal(await evaluate('document.activeElement.id'), 'generation');
      assert.equal(
        await evaluate('document.querySelector(".player").dataset.generation'),
        id,
      );
    };
    const continuity = async () => {
      assert.equal(await evaluate('__test.audio.length'), 1);
      assert.equal(await evaluate('__test.contexts.length'), 1);
      assert.equal(
        await evaluate('document.getElementById("visual")===__test.canvas'),
        true,
      );
      assert.equal(await evaluate('__test.audio[0].src===__test.source'), true);
      assert.ok(
        Math.abs((await evaluate('__test.gain.gain.value')) - 0.37) < 0.000001,
      );
      assert.equal(
        await evaluate('document.querySelectorAll("#playlist li").length'),
        3,
      );
      assert.equal(
        await evaluate('document.getElementById("mode").value'),
        'custom:flow',
      );
      assert.ok(await evaluate('__test.frames.size<=1'));
    };
    await evaluate('__test.events.length=0');
    for (let repeat = 0; repeat < 2; repeat++)
      for (const id of modes) {
        const before = await evaluate('__test.audio[0].currentTime');
        await choose(id);
        await continuity();
        assert.equal(await evaluate('__test.audio[0].paused'), false);
        assert.ok((await evaluate('__test.audio[0].currentTime')) >= before);
        if (!repeat) {
          const screenshot = await send('Page.captureScreenshot', {
            format: 'png',
          });
          fs.writeFileSync(
            path.join(artifacts, `wmp${id}-playing.png`),
            Buffer.from(screenshot.data, 'base64'),
          );
        }
      }
    assert.deepEqual(await evaluate('__test.events'), []);
    await evaluate('document.getElementById("play").click()');
    await until('__test.audio[0].paused');
    const pausedTime = await evaluate('__test.audio[0].currentTime');
    await evaluate('__test.events.length=0');
    for (const id of modes) {
      await choose(id);
      await continuity();
      assert.equal(await evaluate('__test.audio[0].paused'), true);
      assert.equal(await evaluate('__test.audio[0].currentTime'), pausedTime);
      assert.equal(await evaluate('__test.frames.size'), 0);
      await evaluate('document.querySelector("[data-view=library]").click()');
      assert.equal(
        await evaluate('document.getElementById("library-view").hidden'),
        false,
      );
      if (id !== '8') {
        await evaluate(
          'document.querySelector("[data-library-group=artist]").click()',
        );
        assert.ok(
          await evaluate(
            'document.querySelectorAll(".library-track").length===3',
          ),
        );
      }
      if (id === '9') {
        await evaluate(
          'document.querySelector("[data-library-search]").value="does-not-exist";document.querySelector("[data-library-search]").dispatchEvent(new Event("input",{bubbles:true}))',
        );
        assert.equal(
          await evaluate('document.querySelectorAll(".library-track").length'),
          0,
        );
        await evaluate(
          'document.querySelector("[data-library-search]").value="";document.querySelector("[data-library-search]").dispatchEvent(new Event("input",{bubbles:true}))',
        );
        assert.equal(
          await evaluate('document.querySelectorAll(".library-track").length'),
          3,
        );
      }
      const screenshot = await send('Page.captureScreenshot', {
        format: 'png',
      });
      fs.writeFileSync(
        path.join(artifacts, `wmp${id}-library.png`),
        Buffer.from(screenshot.data, 'base64'),
      );
      await send('Emulation.setDeviceMetricsOverride', {
        width: 760,
        height: 560,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await delay(150);
      assert.equal(await evaluate('document.documentElement.scrollWidth'), 760);
      assert.equal(
        await evaluate('document.documentElement.scrollHeight'),
        560,
      );
      const small = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(
        path.join(artifacts, `wmp${id}-small-library.png`),
        Buffer.from(small.data, 'base64'),
      );
      await evaluate('document.querySelector("[data-view=now]").click()');
      assert.ok(
        await evaluate(
          'document.getElementById("visual").getBoundingClientRect().bottom <= document.getElementById("seek").getBoundingClientRect().top',
        ),
      );
      await send('Emulation.clearDeviceMetricsOverride');
      await evaluate('document.querySelector("[data-view=now]").click()');
    }
    assert.deepEqual(await evaluate('__test.events'), []);
    // Exercise each presentation's shared controls and generation-specific commands.
    for (const id of modes) {
      await choose(id);
      await evaluate('document.getElementById("play").click()');
      await until('!__test.audio[0].paused');
      await evaluate(
        'document.getElementById("seek").value=400;document.getElementById("seek").dispatchEvent(new Event("input",{bubbles:true}))',
      );
      assert.ok(
        await evaluate(
          '__test.audio[0].currentTime > __test.audio[0].duration*.39',
        ),
      );
      await evaluate('document.getElementById("stop").click()');
      assert.equal(await evaluate('__test.audio[0].currentTime'), 0);
      await evaluate('document.getElementById("next").click()');
      await until('!__test.audio[0].paused');
      assert.equal(
        await evaluate(
          '[...document.querySelectorAll("#playlist li")].findIndex(item=>item.querySelector(".current"))',
        ),
        1,
      );
      if (id !== '8') {
        if (['11', '12'].includes(id))
          await evaluate(
            'document.querySelectorAll("#playlist .track-select")[2].dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))',
          );
        else
          await evaluate(
            'document.querySelector("[data-quickaccess]").value=2;document.querySelector("[data-quickaccess]").dispatchEvent(new Event("change",{bubbles:true}))',
          );
        await until(
          'document.querySelectorAll("#playlist li")[2].querySelector(".current")!==null',
        );
        await evaluate('document.querySelector("[data-command=mute]").click()');
        assert.equal(await evaluate('__test.gain.gain.value === 0'), true);
        const other = id === '7' ? '9' : '7';
        await choose(other);
        assert.equal(
          await evaluate(
            'document.querySelector("[data-command=mute]").getAttribute("aria-pressed")',
          ),
          'true',
        );
        await evaluate('document.querySelector("[data-command=mute]").click()');
        assert.equal(await evaluate('__test.gain.gain.value === 0'), false);
        await choose(id);
        await evaluate(
          'document.querySelector(".historical-menubar details:nth-child(2)").open=true;document.querySelector(".historical-menubar [data-view=library]").click()',
        );
        assert.equal(
          await evaluate('document.getElementById("library-view").hidden'),
          false,
        );
        assert.equal(
          await evaluate(
            'document.querySelectorAll(".historical-menubar details[open]").length',
          ),
          0,
        );
      }
      await evaluate('document.getElementById("previous").click()');
      await until('!__test.audio[0].paused');
      await evaluate('document.getElementById("play").click()');
      // Return to the first track for the next presentation's control checks.
      await evaluate(
        'document.querySelector("#playlist .track-select").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))',
      );
      await until('!__test.audio[0].paused');
      await evaluate('document.getElementById("play").click()');
    }
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    for (const id of modes) {
      await choose(id);
      await evaluate(
        'document.querySelector("[data-view=now]").click();document.getElementById("fullscreen").click()',
      );
      await until(
        'document.fullscreenElement?.id==="visual-stage" && !document.getElementById("fullscreen").disabled',
      );
      assert.equal(
        await evaluate(
          'getComputedStyle(document.getElementById("visual-stage")).margin',
        ),
        '0px',
      );
      assert.equal(await evaluate('__test.audio[0].paused'), true);
      await evaluate('document.getElementById("fullscreen").click()');
      await until(
        '!document.fullscreenElement && !document.getElementById("fullscreen").disabled',
      );
    }
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await choose(modes[0]);
    await send('Page.reload');
    await delay(400);
    await until('!!document.getElementById("generation")');
    assert.equal(
      await evaluate('document.querySelector(".player").dataset.generation'),
      modes[0],
    );
    assert.deepEqual(errors, []);
    console.log(
      `PASS using ${path.basename(fixture)}: ${modes.join(' → ')} playback/paused switching, shared audio/canvas, playlist, volume, visualization, library, resize and persisted generation.`,
    );
    console.log(`Screenshots: ${artifacts}`);
  } finally {
    if (original !== undefined)
      await evaluate(
        original === null
          ? 'localStorage.removeItem("wmp8-settings")'
          : `localStorage.setItem('wmp8-settings',${JSON.stringify(original)})`,
      );
    if (hook)
      await send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await send('Page.reload');
    ws.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
