// Exercise every built-in WMP 10/11/12 preset with both native WAV and WASM WMA PCM.
const assert = require('node:assert/strict');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
const music = require('./test-music.cjs');
(async () => {
  const c = await connectPlayer();
  let saved, hook;
  const report = [];
  const change = (id, value) =>
    c.evaluate(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
  try {
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    saved = await c.evaluate(`localStorage.getItem('wmp8-settings')`);
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__presets={targets:[],errors:[]};const E=EventTarget;window.EventTarget=class extends E{constructor(){super();__presets.targets.push(this);this.addEventListener('visualizationerror',e=>__presets.errors.push(e.detail))}};window.__visual=()=>__presets.targets.find(x=>x.registry&&x.legacyCanvas)`,
    });
    await c.send('Page.reload');
    await c.delay(800);
    await c.until(`!!document.getElementById('generation') && !!__visual()`);
    await change('generation', '10');
    await change('visual-scope', 'period');
    await dropFiles(c, [(await music.loopWav()).file, music.wma()]);
    await c.until(`document.querySelectorAll('#playlist li').length===2`);
    for (const [index, backend] of [
      [0, 'native'],
      [1, 'pcm'],
    ]) {
      await c.evaluate(
        `document.querySelector('[data-view="now"]').click();document.querySelectorAll('#playlist .track-select')[${index}].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`,
      );
      await c.until(
        `__visual().active && __visual().level.freq[0].some(x=>x>0)`,
      );
      assert.equal(await c.evaluate(`__visual().engine.backend`), backend);
      if (backend === 'native')
        await c.evaluate(`__visual().engine.element.loop=true`);
      for (const generation of ['10', '11', '12']) {
        await change('generation', generation);
        if (['11', '12'].includes(generation))
          await c.evaluate(
            `document.querySelector('[data-menu="now-playing"]').click();document.querySelector('.menu [data-now-display="visualization"]').click()`,
          );
        const families = await c.evaluate(
          `[...document.getElementById('mode').options].map(x=>x.value)`,
        );
        let presets = 0;
        for (const family of families) {
          await change('mode', family);
          const choices = await c.evaluate(
            `[...document.getElementById('preset').options].map(x=>x.value)`,
          );
          for (const preset of choices) {
            await change('preset', preset);
            await c.until(`__visual().level.freq[0].some(x=>x>0)`);
            const state = await c.evaluate(
              `({preset:__visual().legacy.preset,width:__visual().legacy.width,height:__visual().legacy.height,presenter:__visual().legacy.debug().present,paused:__visual().engine.paused})`,
            );
            assert.equal(String(state.preset), preset);
            assert.ok(state.width > 0 && state.height > 0);
            assert.notEqual(state.presenter, 'none');
            assert.equal(state.paused, false);
            presets++;
          }
        }
        report.push({
          backend,
          generation,
          families: families.length,
          presets,
        });
      }
    }
    assert.deepEqual(await c.evaluate(`__presets.errors`), []);
    assert.deepEqual(c.errors, []);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (saved !== undefined)
      await c.evaluate(
        saved === null
          ? `localStorage.removeItem('wmp8-settings')`
          : `localStorage.setItem('wmp8-settings',${JSON.stringify(saved)})`,
      );
    if (hook)
      await c.send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    await c.send('Page.reload');
    c.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
