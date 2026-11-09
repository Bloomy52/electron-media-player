// Run in a dedicated Electron session: npm start -- -- --remote-debugging-port=9223
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  const downloads = fs.mkdtempSync('/private/tmp/wmp-m9-export-');
  await c.send('Page.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: downloads,
  });
  const change = (id, value, type = 'change') =>
    c.evaluate(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event(${JSON.stringify(type)},{bubbles:true}));})()`,
    );
  const click = (id) =>
    c.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
  const saved = await c.evaluate(
    `[localStorage.getItem('wmp8-settings'),localStorage.getItem('wmp-studio-configurations')]`,
  );
  let hook;
  try {
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__m9={targets:[],contexts:[],loads:0};const E=EventTarget;window.EventTarget=class extends E{constructor(){super();__m9.targets.push(this)}};const A=AudioContext;window.AudioContext=class extends A{constructor(...a){super(...a);__m9.contexts.push(this)}};const AU=Audio;window.Audio=class extends AU{constructor(...a){super(...a);this.addEventListener('loadstart',()=>__m9.loads++)}};window.__vis=()=>__m9.targets.find(x=>x.registry&&x.legacyCanvas);`,
    });
    await c.send('Page.reload');
    await c.delay(800);
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await c.until(`!!document.getElementById('skin-select') && !!__vis()`);
    for (const fixture of ['Electrodrome.wav', 'title.wma']) {
      await click('skin-default');
      await click('clear');
      await dropFiles(c, [path.resolve('test_music', fixture)]);
      await c.until(`document.querySelectorAll('#playlist li').length===1`);
      await click('play');
      await c.until(`!__vis().engine.paused && __vis().engine.currentTime>.2`);
      const loads = await c.evaluate('__m9.loads');
      const contexts = await c.evaluate('__m9.contexts.length');
      assert.equal(contexts, 1);
      assert.equal(
        await c.evaluate('__vis().engine.backend'),
        fixture.endsWith('.wma') ? 'pcm' : 'native',
      );
      for (const generation of ['7', '8', '9', '10', '11', '12']) {
        await change('generation', generation);
        for (const skin of ['silver', 'midnight']) {
          await change('skin-select', skin);
          for (const layout of ['full', 'compact']) {
            const before = await c.evaluate('__vis().engine.currentTime');
            await change('skin-layout', layout);
            await c.delay(80);
            assert.ok(
              await c.evaluate(
                `!__vis().engine.paused && __vis().engine.currentTime>=${before}-.1`,
              ),
            );
            assert.equal(await c.evaluate('__m9.loads'), loads);
            assert.equal(await c.evaluate('__m9.contexts.length'), contexts);
            assert.equal(
              await c.evaluate(`document.querySelectorAll('#play').length`),
              1,
            );
            assert.ok(
              await c.evaluate(
                `document.getElementById('play').getBoundingClientRect().height>0`,
              ),
            );
            if (layout === 'compact')
              assert.equal(await c.evaluate('__vis().canDraw'), false);
          }
        }
      }
      await click('play');
      assert.equal(await c.evaluate('__vis().engine.paused'), true);
      await click('play');
      await c.until('!__vis().engine.paused');
      await change('volume', '37', 'input');
      assert.equal(await c.evaluate('__vis().engine.volume'), 0.37);
      await click('studio-open');
      assert.equal(
        await c.evaluate(
          `document.getElementById('visualization-studio').open && __vis().canDraw`,
        ),
        true,
      );
      const selectedPreset = await c.evaluate(
        'document.getElementById("preset").options[1].value',
      );
      await change('preset', selectedPreset);
      await change('visual-presentation', 'aspect');
      await change('visual-pacing', '15');
      await change('sensitivity', '1.5', 'input');
      await change('studio-background', '#123456', 'input');
      await change('studio-name', 'Smoke configuration');
      await click('studio-save');
      assert.equal(
        await c.evaluate(
          `document.getElementById('studio-message').textContent`,
        ),
        'Configuration saved.',
      );
      const fixtureDownloads = path.join(downloads, fixture);
      fs.mkdirSync(fixtureDownloads);
      await c.send('Page.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath: fixtureDownloads,
      });
      await click('studio-export');
      const exportedPath = path.join(
        fixtureDownloads,
        'wmp-visualization.json',
      );
      for (let i = 0; i < 50 && !fs.existsSync(exportedPath); i++)
        await c.delay(100);
      const exported = JSON.parse(fs.readFileSync(exportedPath, 'utf8'));
      assert.equal(exported.configuration.background, '#123456');
      assert.equal(exported.configuration.pacing, 15);
      assert.equal(
        exported.configuration.settings['legacy:bars'].preset,
        selectedPreset,
      );
      await click('studio-reset');
      assert.equal(await c.evaluate('__vis().pacing'), 'wmp');
      await click('studio-load');
      assert.deepEqual(
        await c.evaluate(
          `[__vis().pacing,__vis().sensitivity,__vis().background]`,
        ),
        [15, 1.5, '#123456'],
      );
      await c.evaluate(
        `(()=>{const input=document.getElementById('studio-import');const dt=new DataTransfer();dt.items.add(new File(['{"format":"wmp-reimagined-visualization","version":1,"configuration":{"script":"evil"}}'],'bad.json'));input.files=dt.files;input.dispatchEvent(new Event('change'));})()`,
      );
      await c.until(
        `document.getElementById('studio-message').textContent.startsWith('Import rejected')`,
      );
      assert.equal(await c.evaluate('__vis().pacing'), 15);
      const doc = await c.send('DOM.getDocument');
      const inputNode = await c.send('DOM.querySelector', {
        nodeId: doc.root.nodeId,
        selector: '#studio-import',
      });
      await c.send('DOM.setFileInputFiles', {
        nodeId: inputNode.nodeId,
        files: [exportedPath],
      });
      await c.until(
        `document.getElementById('studio-message').textContent==='Configuration applied.'`,
      );
      assert.equal(await c.evaluate('__vis().pacing'), 15);
      await c.until('__vis().level.freq[0].some(x=>x>0)');
      assert.equal(
        await c.evaluate('__vis().settings[__vis().mode].preset'),
        selectedPreset,
      );
      await c.delay(250);
      assert.ok(
        await c.evaluate(
          `!__vis().engine.paused && typeof __vis().unsubscribe==='function'`,
        ),
      );
      await c
        .send('Page.captureScreenshot', { format: 'png' })
        .then((result) =>
          fs.writeFileSync(
            `/private/tmp/m9-studio-${fixture}.png`,
            Buffer.from(result.data, 'base64'),
          ),
        );
      await change('visual-scope', 'all');
      await change('mode', 'legacy:plenoptic');
      assert.equal(
        await c.evaluate('document.getElementById("visual-scale").disabled'),
        true,
      );
      await change('mode', 'custom:flow');
      assert.equal(
        await c.evaluate('document.getElementById("palette").disabled'),
        false,
      );
      await change('palette', 'aurora');
      await change('studio-name', 'Custom smoke');
      await click('studio-save');
      await click('studio-reset');
      await change('studio-saved', 'Custom smoke');
      await click('studio-load');
      assert.deepEqual(await c.evaluate('[__vis().mode,__vis().palette]'), [
        'custom:flow',
        'aurora',
      ]);
      await change('studio-saved', 'Smoke configuration');
      await click('studio-load');
      await click('studio-close');
      assert.equal(await c.evaluate('__vis().canDraw'), false);
      await change('skin-layout', 'full');
      await c
        .send('Page.captureScreenshot', { format: 'png' })
        .then((result) =>
          fs.writeFileSync(
            `/private/tmp/m9-skin-${fixture}.png`,
            Buffer.from(result.data, 'base64'),
          ),
        );
      await click('skin-default');
      assert.equal(
        await c.evaluate(`document.querySelector('.player').dataset.skin`),
        'default',
      );
      await change('skin-select', 'silver');
      await change('skin-layout', 'compact');
      await c.send('Emulation.setDeviceMetricsOverride', {
        width: 760,
        height: 560,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await c.delay(100);
      assert.ok(
        await c.evaluate(
          'document.getElementById("play").getBoundingClientRect().bottom<560',
        ),
      );
      await c
        .send('Page.captureScreenshot', { format: 'png' })
        .then((result) =>
          fs.writeFileSync(
            `/private/tmp/m9-compact-${fixture}.png`,
            Buffer.from(result.data, 'base64'),
          ),
        );
      await change('skin-layout', 'full');
      await c.evaluate(
        'document.querySelector(".skin-content [data-view=library]").click()',
      );
      assert.equal(
        await c.evaluate('document.getElementById("library-view").hidden'),
        false,
      );
      assert.ok(
        await c.evaluate(
          'document.getElementById("library-list").textContent.length>0',
        ),
      );
      await change('skin-layout', 'compact');
      await c.send('Emulation.clearDeviceMetricsOverride');
      await c.send('Page.reload');
      await c.delay(800);
      assert.equal(
        await c.evaluate('__vis().settings[__vis().mode].preset'),
        selectedPreset,
      );
      assert.deepEqual(
        await c.evaluate(
          `[document.getElementById('skin-select').value,document.getElementById('skin-layout').value,__vis().pacing,__vis().background]`,
        ),
        ['silver', 'compact', 15, '#123456'],
      );
    }
    assert.deepEqual(c.errors, []);
    console.log(
      'Passed: 24 skin/generation/layout combinations per fixture, WAV/WMA playback continuity, compact suspension, Studio preview, save/load, downloaded export/import, invalid imports, defaults and reload persistence.',
    );
  } finally {
    if (hook)
      await c.send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    await c.evaluate(
      `(()=>{const keys=['wmp8-settings','wmp-studio-configurations'];const values=${JSON.stringify(saved)};keys.forEach((key,i)=>values[i]===null?localStorage.removeItem(key):localStorage.setItem(key,values[i]));})()`,
    );
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
