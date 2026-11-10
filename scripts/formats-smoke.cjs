const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
async function main() {
  const client = await connectPlayer();
  const { send, evaluate, until, delay } = client;
  let hook;
  let saved;
  try {
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    saved = await evaluate('localStorage.getItem("wmp8-settings")');
    hook = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: require('./audio-hooks.cjs'),
    });
    await send('Page.reload');
    await delay(500);
    await until('!!document.getElementById("generation") && !!window.__test');
    assert.equal(await evaluate('crossOriginIsolated'), true);
    await evaluate(
      "document.getElementById('clear').click();document.getElementById('repeat').value='off';document.getElementById('repeat').dispatchEvent(new Event('change'))",
    );
    if (process.env.WMP_FORCE_WASM)
      await evaluate("__test.audio[0].canPlayType = () => ''");
    const folder = path.resolve(process.env.WMP_TEST_MUSIC_DIR || 'test_music');
    const files = fs
      .readdirSync(folder)
      .filter((n) => !n.startsWith('invalid'))
      .filter((n) =>
        /\.(wav|wma|aiff?|m4a|flac|mp3|ogg|oga|aac|opus|asf)$/i.test(n),
      )
      .map((n) => path.join(folder, n));
    await dropFiles(client, files);
    await until(
      `document.querySelectorAll('#playlist li').length===${files.length}`,
      60,
    );
    const results = [];
    for (let index = 0; index < files.length; index++) {
      await evaluate(
        `document.querySelectorAll('#playlist .track-select')[${index}].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`,
      );
      await until(
        `__test.engine?.track?.name===${JSON.stringify(path.basename(files[index]))} && !__test.engine.paused && __test.engine.currentTime>.1`,
      );
      await evaluate(
        '__test.tapBlocks=0;__test.outputs[0].port.postMessage({type:"tap",value:true})',
      );
      await delay(700);
      assert.ok(await evaluate('__test.tapBlocks > 0'));
      assert.equal(await evaluate('__test.tapLength'), 4096);
      if (await evaluate('!document.getElementById("track-artwork").hidden'))
        await until(
          'document.getElementById("track-artwork").naturalWidth > 0',
        );
      const pcm = await evaluate('__test.source?.mode==="pcm"');
      const state = await evaluate(
        `({backend:__test.source?.mode,signal:(()=>{const a=new Uint8Array(__test.analyser.frequencyBinCount);__test.analyser.getByteFrequencyData(a);return Math.max(...a)})(),position:__test.position?.frames,buffered:__test.source?.buffer?Atomics.load(new Int32Array(__test.source.buffer,0,8),2):0,rate:__test.contexts[0].sampleRate})`,
      );
      assert.ok(state.signal > 0, `${files[index]} produced no analysed audio`);
      assert.ok(state.buffered <= state.rate * 8);
      assert.equal(await evaluate('__test.contexts.length'), 1);
      await evaluate('document.getElementById("play").click()');
      const before = await evaluate(
        'document.getElementById("elapsed").textContent',
      );
      await delay(300);
      assert.equal(
        await evaluate('document.getElementById("elapsed").textContent'),
        before,
      );
      await evaluate(
        'document.getElementById("play").click();document.getElementById("seek").value=500;document.getElementById("seek").dispatchEvent(new Event("input"))',
      );
      await delay(600);
      assert.ok(
        await evaluate('Number(document.getElementById("seek").value) >= 490'),
      );
      assert.equal(
        await evaluate(
          'document.getElementById("play").getAttribute("aria-label")',
        ),
        'Pause',
      );
      for (const generation of ['7', '8', '9', '10', '11', '12'])
        await evaluate(
          `document.getElementById('generation').value='${generation}';document.getElementById('generation').dispatchEvent(new Event('change'))`,
        );
      assert.equal(await evaluate('__test.contexts.length'), 1);
      await evaluate(
        'document.getElementById("volume").value=25;document.getElementById("volume").dispatchEvent(new Event("input"))',
      );
      assert.equal(await evaluate('__test.gain.gain.value'), 0.25);
      results.push({ file: path.basename(files[index]), pcm, ...state });
      console.log(results.at(-1));
    }
    console.log(
      'Metadata',
      await evaluate(
        '__test.metadata.map(m=>({title:m.title,codec:m.codec,container:m.container,duration:m.duration,artwork:!!m.artwork,rate:m.sampleRate,channels:m.channels}))',
      ),
    );
    await evaluate('document.getElementById("clear").click()');
    await delay(500);
    console.log('Worker metrics', await evaluate('__test.metrics'));
    assert.deepEqual(client.errors, []);
    console.log(
      'PASS format playback, pause/resume, seeking, shared analysis/context/interfaces and bounded buffers',
    );
  } finally {
    if (saved !== undefined)
      await evaluate(
        saved === null
          ? 'localStorage.removeItem("wmp8-settings")'
          : `localStorage.setItem('wmp8-settings',${JSON.stringify(saved)})`,
      );
    if (hook)
      await send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await send('Page.reload');
    client.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
