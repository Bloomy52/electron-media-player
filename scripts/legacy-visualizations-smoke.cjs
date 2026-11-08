// Dedicated Electron integration session; restores preferences and clears its test playlist.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { connectPlayer, dropFiles, processSnapshot } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  let hook, saved;
  const artifacts = fs.mkdtempSync(
    path.join(os.tmpdir(), 'wmp-legacy-visualizations-'),
  );
  const report = { families: [], presets: 0, artifacts };
  const change = async (id, value) =>
    c.evaluate(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
  try {
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    saved = await c.evaluate(`localStorage.getItem('wmp8-settings')`);
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
    window.__legacyTest={targets:[],contexts:[],frames:new Set(),renders:[],failures:[]};
    const ET=EventTarget;window.EventTarget=class extends ET{constructor(){super();__legacyTest.targets.push(this);this.addEventListener('visualizationerror',e=>__legacyTest.failures.push(e.detail))}};
    const AC=AudioContext;window.AudioContext=class extends AC{constructor(...a){super(...a);__legacyTest.contexts.push(this)}};
    const raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window);
    window.requestAnimationFrame=fn=>{const id=raf(t=>{__legacyTest.frames.delete(id);fn(t)});__legacyTest.frames.add(id);return id};
    window.cancelAnimationFrame=id=>{__legacyTest.frames.delete(id);cancel(id)};
    window.__visual=()=>__legacyTest.targets.find(x=>x.registry&&x.legacyCanvas);
  `,
    });
    await c.send('Page.reload');
    await c.delay(700);
    await c.until(
      `!!document.getElementById('generation') && typeof __visual === 'function' && !!__visual()`,
    );
    await change('visual-scope', 'period');
    for (const version of ['7', '8', '9']) {
      await change('generation', version);
      const modes = await c.evaluate(
        `[...document.getElementById('mode').options].map(o=>o.value)`,
      );
      assert.equal(modes.includes('legacy:alchemy'), version === '9');
      assert.equal(modes.includes('legacy:battery'), version !== '7');
      assert.equal(modes.includes('legacy:musical'), version !== '9');
    }
    await dropFiles(c, [
      path.resolve('test_music/Electrodrome.wav'),
      path.resolve('test_music/title.wma'),
    ]);
    await c.until(`document.querySelectorAll('#playlist li').length===2`);
    await c.evaluate(
      `document.querySelectorAll('#playlist .track-select')[0].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`,
    );
    await c.until(
      `__visual()?.active && __visual().level.freq[0].some(x=>x>0)`,
    );
    assert.equal(await c.evaluate(`__visual().engine.backend`), 'native');
    const start = await c.evaluate(`__visual().engine.currentTime`);
    for (const family of [
      'alchemy',
      'bars',
      'battery',
      'musical',
      'particle',
      'spikes',
      'ambience',
      'plenoptic',
    ]) {
      await change('generation', family === 'musical' ? '8' : '9');
      await change('mode', 'legacy:' + family);
      await c.until(`__visual().level.freq[0].some(x=>x>0)`);
      await c.evaluate(
        `(()=>{const v=__visual(),render=v.legacy.render.bind(v.legacy);v.legacy.render=level=>{const t=performance.now(),s=render(level);let hash=0;for(let i=0;i<s.px.length;i+=31)hash=(Math.imul(hash,31)+s.px[i])|0;__legacyTest.renders.push({family:v.mode,ms:performance.now()-t,hash,freq:Math.max(...level.freq[0])});return s}})()`,
      );
      await c.delay(250);
      const presets = await c.evaluate(
        `[...document.getElementById('preset').options].map(x=>x.value)`,
      );
      for (const preset of presets) {
        await change('preset', preset);
        await c.delay(45);
        report.presets++;
      }
      await c.delay(200);
      const result = await c.evaluate(
        `({family:__visual().mode,debug:__visual().legacy.debug(),freq:Math.max(...__visual().level.freq[0]),time:__visual().engine.currentTime})`,
      );
      report.families.push(result);
      assert.ok(result.time > start);
      fs.writeFileSync(
        path.join(artifacts, family + '.png'),
        Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
      );
    }
    assert.equal(await c.evaluate(`__legacyTest.contexts.length`), 1);
    await change('mode', 'legacy:bars');
    await change('visual-backend', '2d');
    assert.equal(await c.evaluate(`__visual().legacy.debug().present`), '2d');
    await change('visual-scale', '0.5');
    await c.delay(100);
    assert.equal(
      await c.evaluate(`__visual().legacy.width`),
      await c.evaluate(`Math.round(__visual().legacyCanvas.width*.5)`),
    );
    await change('visual-scale', 'original');
    await c.evaluate(`document.getElementById('fullscreen').click()`);
    await c.until(
      `!!document.fullscreenElement && !document.getElementById('fullscreen').disabled`,
    );
    // macOS's native fullscreen animation can outlast Chromium's resolved request.
    await c.delay(1500);
    await c.evaluate(`document.getElementById('fullscreen').click()`);
    await c.until(
      `!document.fullscreenElement && !document.getElementById('fullscreen').disabled`,
    );
    await c.send('Emulation.setDeviceMetricsOverride', {
      width: 760,
      height: 560,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await c.delay(150);
    assert.ok(await c.evaluate(`__visual().legacy.width>0`));
    await c.send('Emulation.clearDeviceMetricsOverride');
    await c.evaluate(`__visual().engine.pause()`);
    await c.delay(150);
    const paused = await c.evaluate(`__visual().engine.currentTime`);
    await c.delay(200);
    assert.ok(
      Math.abs((await c.evaluate(`__visual().engine.currentTime`)) - paused) <
        0.1,
    );
    assert.equal(await c.evaluate(`__legacyTest.frames.size`), 0);
    assert.ok(await c.evaluate(`__visual().level.freq[0].every(x=>x===0)`));
    for (const version of ['7', '8', '9']) await change('generation', version);
    assert.ok(await c.evaluate(`__visual().engine.paused`));
    await c.evaluate(
      `document.querySelectorAll('#playlist .track-select')[1].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`,
    );
    await c.until(
      `__visual().active && __visual().engine.backend==='pcm' && __visual().level.freq[0].some(x=>x>0)`,
    );
    await change('visual-backend', 'auto');
    await change('visual-scope', 'all');
    const families = await c.evaluate(
      `[...document.getElementById('mode').options].map(x=>x.value)`,
    );
    // Smoke each extra engine at its original dimensions, without changing its algorithms.
    for (const family of families) {
      await change('mode', family);
      await c.delay(120);
      assert.ok(await c.evaluate(`__legacyTest.frames.size<=1`));
      assert.equal(await c.evaluate(`__visual().mode`), family);
    }
    await change('mode', 'legacy:bars');
    await c.until(`__visual().level.freq[0].some(x=>x>0)`);
    const before = await processSnapshot();
    await c.delay(5000);
    const after = await processSnapshot();
    report.cpuSeconds = after.map((p) => ({
      type: p.type,
      seconds:
        p.cpuTime - (before.find((x) => x.id === p.id)?.cpuTime || p.cpuTime),
    }));
    report.renderMs = await c.evaluate(
      `(()=>{const a=__legacyTest.renders.map(x=>x.ms).sort((a,b)=>a-b);return {count:a.length,median:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a.at(-1)}})()`,
    );
    report.familyRenderMs = await c.evaluate(
      `(()=>{const groups={};for(const r of __legacyTest.renders)(groups[r.family]??=[]).push(r.ms);return Object.fromEntries(Object.entries(groups).map(([id,a])=>{a.sort((x,y)=>x-y);return [id,{count:a.length,median:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a.at(-1)}]}))})()`,
    );
    report.extraFamilies = families.length;
    assert.deepEqual(await c.evaluate(`__legacyTest.failures`), []);
    await change('generation', '8');
    await change('visual-scope', 'extended');
    await change('mode', 'legacy:battery');
    await c.send('Page.reload');
    await c.delay(700);
    await c.until(
      `document.getElementById('mode')?.value==='legacy:battery' && !!document.getElementById('generation')`,
    );
    assert.equal(
      await c.evaluate(`document.getElementById('visual-scope').value`),
      'extended',
    );
    assert.equal(
      await c.evaluate(`document.getElementById('generation').value`),
      '8',
    );
    await c.evaluate(
      `(()=>{const v=__visual();v.destroy();v.destroy();return v.engine.subscribers.size})()`,
    );
    assert.equal(await c.evaluate(`__visual().engine.subscribers.size`), 0);
    assert.equal(await c.evaluate(`__legacyTest.frames.size`), 0);
    assert.equal(
      await c.evaluate(`document.querySelectorAll('#legacy-visual').length`),
      0,
    );
    assert.deepEqual(await c.evaluate(`__legacyTest.failures`), []);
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
