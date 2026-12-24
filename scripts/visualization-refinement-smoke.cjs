// Dedicated local Electron session. Uses ignored supplied music and restores saved preferences.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { connectPlayer, dropFiles, processSnapshot } = require('./cdp.cjs');
const music = require('./test-music.cjs');
async function main() {
  const c = await connectPlayer();
  const artifacts = fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-refinement-'));
  let hook, saved;
  const report = { artifacts };
  const change = (id, value) =>
    c.evaluate(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
  const click = (id) =>
    c.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
  const key = async (key, code, modifiers = 0) => {
    await c.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key,
      code,
      modifiers,
      windowsVirtualKeyCode: {
        ArrowDown: 40,
        ArrowUp: 38,
        ArrowLeft: 37,
        ArrowRight: 39,
        F11: 122,
        Escape: 27,
      }[key],
    });
    await c.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      modifiers,
    });
  };
  const idle = () =>
    c.evaluate(
      `__visual().frame===null && __visual().timer===null && __visual().engine.subscribers.size===0`,
    );
  try {
    saved = await c.evaluate(`localStorage.getItem('wmp8-settings')`);
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__refine={targets:[],contexts:[],errors:[]};const E=EventTarget;window.EventTarget=class extends E{constructor(){super();__refine.targets.push(this);this.addEventListener('visualizationerror',e=>__refine.errors.push(e.detail))}};const AC=AudioContext;window.AudioContext=class extends AC{constructor(...a){super(...a);__refine.contexts.push(this)}};window.__visual=()=>__refine.targets.find(x=>x.registry&&x.legacyCanvas);`,
    });
    await c.send('Page.reload');
    await c.delay(800);
    await c.until(`!!document.getElementById('generation') && !!__visual()`);
    await change('generation', '8');
    await change('visual-scope', 'period');
    await change('mode', 'legacy:bars');
    await change('visual-pacing', 'wmp');
    const songs = [
      (await music.loopWav()).file,
      music.wma(),
      await music.m4a(),
    ];
    // Chromium plays AAC itself; other M4A codecs, such as ALAC, go through PCM.
    const m4aBackend =
      (await music.probe(songs[2])).streams.find(
        (stream) => stream.codec_type === 'audio',
      )?.codec_name === 'aac'
        ? 'native'
        : 'pcm';
    await dropFiles(c, songs);
    await c.until(
      `document.querySelectorAll('#playlist .track-select').length===3`,
    );
    const play = async (index) => {
      await c.evaluate(
        `document.querySelectorAll('#playlist .track-select')[${index}].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`,
      );
      await c.until(
        `__visual().active && __visual().level.freq[0].some(x=>x>0)`,
      );
    };
    await play(0);
    await click('visual-menu-toggle');
    assert.ok(
      await c.evaluate(`!document.getElementById('visual-menu').hidden`),
    );
    assert.equal(
      await c.evaluate(
        `document.getElementById('visual-menu-toggle').getAttribute('aria-expanded')`,
      ),
      'true',
    );
    await c.evaluate(
      `document.querySelector('#visual-families [data-family="legacy:bars"]').click()`,
    );
    await c.evaluate(
      `document.querySelector('#visual-presets [data-preset="5"]').click()`,
    );
    assert.equal(
      await c.evaluate(`document.getElementById('preset').value`),
      '5',
    );
    assert.ok(
      await c.evaluate(`document.getElementById('visual-menu').hidden`),
    );
    await c.evaluate(`document.getElementById('visual-stage').focus()`);
    await key('ArrowDown', 'ArrowDown', 1);
    assert.equal(
      await c.evaluate(`document.getElementById('preset').value`),
      '6',
    );
    await key('ArrowUp', 'ArrowUp', 1);
    assert.equal(
      await c.evaluate(`document.getElementById('preset').value`),
      '5',
    );
    await key('ArrowRight', 'ArrowRight', 1);
    assert.notEqual(await c.evaluate(`__visual().mode`), 'legacy:bars');
    await key('ArrowLeft', 'ArrowLeft', 1);
    assert.equal(await c.evaluate(`__visual().mode`), 'legacy:bars');
    assert.equal(
      await c.evaluate(`document.getElementById('preset').value`),
      '5',
    );
    await click('visual-menu-toggle');
    await key('ArrowRight', 'ArrowRight');
    assert.equal(
      await c.evaluate(`document.activeElement.parentElement.id`),
      'visual-presets',
    );
    await key('ArrowLeft', 'ArrowLeft');
    assert.equal(
      await c.evaluate(`document.activeElement.parentElement.id`),
      'visual-families',
    );
    await key('Escape', 'Escape');
    assert.ok(
      await c.evaluate(`document.getElementById('visual-menu').hidden`),
    );
    // Real preset switching keeps the same upstream raw engine and one bounded PCM observer.
    await c.evaluate(
      `window.__raw=__visual().legacy;for(let i=0;i<100;i++)document.getElementById('preset-forward').click()`,
    );
    assert.ok(
      await c.evaluate(
        `__visual().legacy===__raw && __visual().engine.subscribers.size===1`,
      ),
    );
    for (const version of ['7', '8', '9']) {
      await change('generation', version);
      await c.until(`__visual().level.freq[0].some(x=>x>0)`);
      assert.ok(await c.evaluate(`!__visual().engine.paused`));
    }
    await change('mode', 'legacy:battery');
    await change('visual-presentation', 'native');
    assert.ok(
      await c.evaluate(
        `__visual().legacyCanvas.width===384 && __visual().legacyCanvas.height===288 && parseInt(__visual().legacyCanvas.style.width)===384`,
      ),
    );
    await change('visual-presentation', 'aspect');
    assert.ok(
      await c.evaluate(
        `Math.abs(parseFloat(__visual().legacyCanvas.style.width)/parseFloat(__visual().legacyCanvas.style.height)-4/3)<.01`,
      ),
    );
    await change('visual-presentation', 'stretch');
    assert.ok(
      await c.evaluate(
        `__visual().legacyCanvas.width===document.getElementById('visual-stage').clientWidth && __visual().legacyCanvas.height===document.getElementById('visual-stage').clientHeight`,
      ),
    );
    await change('mode', 'legacy:bars');
    await change('visual-scale', '0.5');
    assert.ok(
      await c.evaluate(
        `Math.abs(__visual().legacy.width-__visual().legacyCanvas.width*.5)<1`,
      ),
    );
    await change('visual-backend', '2d');
    assert.equal(await c.evaluate(`__visual().legacy.debug().present`), '2d');
    await change('visual-backend', 'auto');
    await change('visual-scale', 'original');
    await c.evaluate(`document.getElementById('visual-stage').focus()`);
    await key('F11', 'F11');
    await c.until(
      `!!document.fullscreenElement && !document.getElementById('fullscreen').disabled`,
    );
    await c.delay(1500);
    assert.ok(
      await c.evaluate(
        `document.getElementById('visual-stage').contains(document.getElementById('visual-settings'))`,
      ),
    );
    await c.evaluate(`document.getElementById('visual-stage').focus()`);
    await c.until(
      `document.getElementById('visual-stage').classList.contains('controls-idle')`,
      8,
    );
    assert.ok(
      await c.evaluate(
        `document.getElementById('visual-stage').classList.contains('controls-idle')`,
      ),
    );
    await c.evaluate(
      `document.getElementById('visual-stage').dispatchEvent(new PointerEvent('pointermove',{bubbles:true}))`,
    );
    assert.ok(
      await c.evaluate(
        `!document.getElementById('visual-stage').classList.contains('controls-idle')`,
      ),
    );
    await click('visual-menu-toggle');
    assert.ok(
      await c.evaluate(`!document.getElementById('visual-menu').hidden`),
    );
    fs.writeFileSync(
      path.join(artifacts, 'fullscreen-menu.png'),
      Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
    );
    await click('visual-menu-toggle');
    await click('fullscreen');
    await c.until(
      `!document.fullscreenElement && !document.getElementById('fullscreen').disabled`,
    );
    await c.delay(1000);
    assert.ok(
      await c.evaluate(
        `document.getElementById('options-dialog').contains(document.getElementById('visual-settings'))`,
      ),
    );
    await c.send('Emulation.setDeviceMetricsOverride', {
      width: 760,
      height: 560,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await c.delay(150);
    await click('visual-menu-toggle');
    assert.ok(
      await c.evaluate(
        `(()=>{const m=document.getElementById('visual-menu').getBoundingClientRect(),s=document.getElementById('visual-stage').getBoundingClientRect();return m.right<=s.right+1 && m.bottom<=s.bottom+1})()`,
      ),
    );
    fs.writeFileSync(
      path.join(artifacts, 'window-menu.png'),
      Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
    );
    await click('visual-menu-toggle');
    await c.send('Emulation.clearDeviceMetricsOverride');
    const activeBefore = await processSnapshot();
    await c.delay(3000);
    const activeAfter = await processSnapshot();
    report.activeCpu = activeAfter.map((p) => ({
      type: p.type,
      seconds:
        p.cpuTime -
        (activeBefore.find((x) => x.id === p.id)?.cpuTime || p.cpuTime),
    }));
    const beforeHide = await c.evaluate(`__visual().engine.currentTime`);
    await c.evaluate(`document.querySelector('[data-view="library"]').click()`);
    assert.ok(await idle());
    const cpuBefore = await processSnapshot();
    await c.delay(3000);
    const cpuAfter = await processSnapshot();
    report.hiddenCpu = cpuAfter.map((p) => ({
      type: p.type,
      seconds:
        p.cpuTime -
        (cpuBefore.find((x) => x.id === p.id)?.cpuTime || p.cpuTime),
    }));
    assert.ok(await idle());
    assert.ok(
      await c.evaluate(`__visual().engine.currentTime>${beforeHide}+2`),
    );
    await c.evaluate(`document.querySelector('[data-view="now"]').click()`);
    await c.until(`__visual().level.freq[0].some(x=>x>0)`);
    // Exercise the native-visibility handler independently of document.hidden.
    // Actual OS minimization is a separate manual check when native automation is unavailable.
    await c.evaluate(`__visual().setWindowVisible(false)`);
    assert.ok(await idle());
    await c.delay(150);
    assert.ok(await idle());
    await c.evaluate(`__visual().setWindowVisible(true)`);
    await c.until(`__visual().level.freq[0].some(x=>x>0)`);
    // Check custom effects follow the same immediate visibility suspension.
    await change('visual-scope', 'all');
    assert.ok(
      await c.evaluate(
        `[...document.getElementById('mode').options].find(o=>o.value==='legacy:musical').text.includes('Bundled in other WMP generations')`,
      ),
    );
    await change('mode', 'custom:flow');
    await c.evaluate(`document.querySelector('[data-view="library"]').click()`);
    assert.ok(
      await c.evaluate(
        `__visual().custom.suspended && __visual().custom.frame===null`,
      ),
    );
    await c.evaluate(`document.querySelector('[data-view="now"]').click()`);
    await change('visual-scope', 'period');
    await change('mode', 'legacy:particle');
    await c.evaluate(`__visual().engine.pause()`);
    await c.delay(200);
    const frame = await c.evaluate(`__visual().legacy.debug().frame`);
    await c.delay(300);
    assert.ok(await c.evaluate(`__visual().legacy.debug().frame>${frame}`));
    await change('visual-pacing', '15');
    await c.delay(100);
    assert.ok(await idle());
    await play(1);
    assert.equal(await c.evaluate(`__visual().engine.backend`), 'pcm');
    await change('mode', 'legacy:bars');
    // Fixed cadence uses no catch-up and can exceed 30 when explicitly selected.
    report.cadence = {};
    for (const pacing of ['wmp', '15', '30', '60']) {
      await change('visual-pacing', pacing);
      await c.evaluate(
        `(()=>{window.__frames=0;const v=__visual();if(!v.legacy.__counted){const r=v.legacy.render.bind(v.legacy);v.legacy.render=l=>{__frames++;return r(l)};v.legacy.__counted=true}})()`,
      );
      await c.delay(2100);
      report.cadence[pacing] = await c.evaluate(`__frames/2.1`);
    }
    assert.ok(report.cadence['15'] >= 10 && report.cadence['15'] <= 18);
    assert.ok(report.cadence['60'] > 40 && report.cadence['60'] <= 65);
    await play(2);
    assert.equal(await c.evaluate(`__visual().engine.backend`), m4aBackend);
    await c.evaluate(
      `new Promise(resolve=>{let i=0;const t=setInterval(()=>{document.querySelectorAll('#playlist .track-select')[i++%3].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));if(i===18){clearInterval(t);resolve()}},40)})`,
    );
    await c.until(`__visual().active && __visual().level.freq[0].some(x=>x>0)`);
    assert.equal(await c.evaluate(`__refine.contexts.length`), 1);
    assert.equal(await c.evaluate(`__visual().engine.subscribers.size`), 1);
    await change('visual-presentation', 'aspect');
    await change('visual-pacing', '15');
    await change('visual-scale', '0.5');
    report.settings = await c.evaluate(`__visual().serialize()`);
    assert.deepEqual(await c.evaluate(`__refine.errors`), []);
    await c.send('Page.reload');
    await c.delay(800);
    await c.until(`!!document.getElementById('generation') && !!__visual()`);
    assert.deepEqual(
      await c.evaluate(`__visual().serialize()`),
      report.settings,
    );
    await c.evaluate(`__visual().destroy();__visual().destroy()`);
    assert.ok(await idle());
    assert.equal(
      await c.evaluate(`document.querySelectorAll('#legacy-visual').length`),
      0,
    );
    assert.deepEqual(c.errors, []);
    fs.writeFileSync(
      path.join(artifacts, 'report.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await c.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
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
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
