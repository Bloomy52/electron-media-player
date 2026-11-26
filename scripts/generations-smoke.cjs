// Dedicated Electron session; local ignored fixtures only. Preferences restored after the run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
const music = require('./test-music.cjs');
async function main() {
  const c = await connectPlayer();
  let hook, saved;
  const artifacts = fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-generations-'));
  const report = { artifacts, checks: [] };
  const change = (id, value) =>
    c.evaluate(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
  const click = (selector) =>
    c.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const select = async (id) => {
    await change('generation', id);
    await c.delay(100);
    assert.equal(
      await c.evaluate(`document.querySelector('.player').dataset.generation`),
      id,
    );
  };
  const continuity = async (position, backend) => {
    assert.equal(await c.evaluate(`__ui().engine.backend`), backend);
    assert.ok(
      await c.evaluate(
        `__ui().engine.currentTime>=${position}-.15 && !__ui().engine.paused`,
      ),
    );
    assert.equal(await c.evaluate(`__generationTest.contexts.length`), 1);
    assert.equal(
      await c.evaluate(`document.querySelectorAll('#playlist li').length`),
      3,
    );
    assert.ok(
      Math.abs((await c.evaluate(`__ui().engine.volume`)) - 0.37) < 0.0001,
    );
  };
  try {
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    saved = await c.evaluate(`localStorage.getItem('wmp8-settings')`);
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__generationTest={targets:[],contexts:[],errors:[],loads:0};const E=EventTarget;window.EventTarget=class extends E{constructor(){super();__generationTest.targets.push(this);this.addEventListener('visualizationerror',e=>__generationTest.errors.push(e.detail))}};const AC=AudioContext;window.AudioContext=class extends AC{constructor(...a){super(...a);__generationTest.contexts.push(this)}};const AudioOriginal=Audio;window.Audio=class extends AudioOriginal{constructor(...a){super(...a);this.addEventListener('loadstart',()=>__generationTest.loads++)}};window.__ui=()=>__generationTest.targets.find(x=>x.registry&&x.legacyCanvas);`,
    });
    await c.send('Page.reload');
    await c.delay(800);
    await c.until(`!!document.getElementById('generation')&&!!__ui()`);
    assert.deepEqual(
      await c.evaluate(
        `[...document.getElementById('generation').options].map(x=>x.value)`,
      ),
      ['7', '8', '9', '10', '11', '12'],
    );
    await change('visual-scope', 'period');
    await change('mode', 'legacy:bars');
    const songs = [
      (await music.loopWav()).file,
      music.wma(),
      await music.m4a(),
    ];
    // Each pass has 8.4s of switch delays before library, CDP and rendering work.
    const minimumSeconds = 30;
    const wavSeconds = await music.duration(songs[0]);
    const wmaSeconds = await music.duration(songs[1]);
    for (const [file, seconds] of [
      [songs[0], wavSeconds],
      [songs[1], wmaSeconds],
    ]) {
      if (seconds < minimumSeconds)
        throw new Error(
          `This check needs at least ${minimumSeconds} seconds of audio; ${file} is ${seconds.toFixed(1)} seconds.`,
        );
    }
    await dropFiles(c, songs);
    await c.until(`document.querySelectorAll('#playlist li').length===3`);
    const play = async (i) => {
      await click('[data-view="now"]');
      await c.evaluate(
        `document.querySelectorAll('#playlist .track-select')[${i}].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`,
      );
      const name = path.basename(songs[i]);
      await c.until(
        `__ui().engine.track?.name===${JSON.stringify(name)} && __ui().active && __ui().level.freq[0].some(x=>x>0)`,
      );
    };
    await play(0);
    await c.evaluate(`__ui().engine.volume=.37`);
    for (const backend of ['native', 'pcm']) {
      if (backend === 'pcm') {
        await play(1);
        assert.ok(
          Math.abs((await c.evaluate(`__ui().engine.duration`)) - wmaSeconds) <
            1,
          'WMA metadata duration survives the prior native track pause event',
        );
      }
      const loads = await c.evaluate(`__generationTest.loads`);
      const position = await c.evaluate(`__ui().engine.currentTime`);
      for (const id of [
        '7',
        '8',
        '9',
        '10',
        '11',
        '12',
        '10',
        '8',
        '12',
        '11',
        '7',
        '9',
      ]) {
        await select(id);
        await continuity(position, backend);
        await click('[data-view="library"]');
        assert.ok(
          await c.evaluate(`!document.getElementById('library-view').hidden`),
        );
        if (id !== '8') {
          await click('[data-library-group="artist"]');
          assert.equal(
            await c.evaluate(
              `document.querySelectorAll('.library-track').length`,
            ),
            3,
          );
        } else
          assert.equal(
            await c.evaluate(
              `document.querySelectorAll('#library-list .track').length`,
            ),
            3,
          );
        await click('[data-view="now"]');
        await c.until(`__ui().level.freq[0].some(x=>x>0)`);
      }
      // Cover every directed generation-to-generation transition with both backends.
      for (const from of ['7', '8', '9', '10', '11', '12']) {
        for (const to of ['7', '8', '9', '10', '11', '12']) {
          await select(from);
          await select(to);
          await continuity(position, backend);
        }
      }
      assert.equal(await c.evaluate(`__generationTest.loads`), loads);
      await c.evaluate(`__ui().engine.pause()`);
      const paused = await c.evaluate(`__ui().engine.currentTime`);
      for (const id of ['12', '11', '10', '9', '8', '7']) {
        await select(id);
        assert.ok(
          await c.evaluate(
            `__ui().engine.paused && Math.abs(__ui().engine.currentTime-${paused})<.1`,
          ),
        );
      }
      await c.evaluate(`__ui().engine.play()`);
      await c.until(`__ui().active`);
      report.checks.push(
        `${backend}: six-generation playback, pause, library and continuity`,
      );
    }
    // Version-specific built-ins and actual engine preset selection.
    for (const id of ['10', '11']) {
      await select(id);
      await change('mode', 'legacy:alchemy');
      await c.until(`__ui().level.freq[0].some(x=>x>0)`);
      assert.equal(
        await c.evaluate(`__ui().legacy.preset`),
        id === '10' ? 2 : 3,
      );
      const families = await c.evaluate(
        `[...document.getElementById('mode').options].map(x=>x.value)`,
      );
      assert.equal(families.length, id === '10' ? 7 : 3);
      assert.ok(!families.includes('legacy:musical'));
      await click('[data-command="visualizations"]');
      assert.ok(
        await c.evaluate(`!document.getElementById('visual-menu').hidden`),
      );
      await click('#visual-menu-toggle');
      await click('[data-command="classic-menus"]');
      assert.ok(
        await c.evaluate(
          `!document.querySelector('.tabbed-classic-menus').hidden`,
        ),
      );
      await c.evaluate(
        `document.dispatchEvent(new KeyboardEvent('keydown',{key:'m',ctrlKey:true,bubbles:true,cancelable:true}))`,
      );
      assert.ok(
        await c.evaluate(
          `document.querySelector('.tabbed-classic-menus').hidden`,
        ),
      );
      assert.ok(
        await c.evaluate(
          `[...document.querySelectorAll('.task-tabs > button')].filter(b=>['Rip','Burn','Sync'].includes(b.textContent)).every(b=>b.disabled)`,
        ),
      );
      await click('[data-view="library"]');
      await c.evaluate(
        `document.querySelector('[data-library-search]').value='does-not-exist';document.querySelector('[data-library-search]').dispatchEvent(new Event('input',{bubbles:true}))`,
      );
      assert.equal(
        await c.evaluate(
          `document.querySelectorAll('.library-track,.album-tile').length`,
        ),
        0,
      );
      await c.evaluate(
        `document.querySelector('[data-library-search]').value='';document.querySelector('[data-library-search]').dispatchEvent(new Event('input',{bubbles:true}))`,
      );
      await click('[data-command="toggle-list"]');
      assert.equal(
        await c.evaluate(
          `getComputedStyle(document.querySelector('.tabbed-list')).display`,
        ),
        'none',
      );
      await click('[data-command="toggle-list"]');
      fs.writeFileSync(
        path.join(artifacts, `wmp${id}-library.png`),
        Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
      );
      await click('[data-view="now"]');
      fs.writeFileSync(
        path.join(artifacts, `wmp${id}-now.png`),
        Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
      );
    }
    await select('11');
    await click('[data-library-group="album"]');
    // Your songs may share artist and album tags, so one tile is enough.
    assert.ok(
      await c.evaluate(`document.querySelectorAll('.album-tile').length>=1`),
    );
    await c.until(
      `Array.from(document.querySelectorAll('.album-tile img')).some(i=>i.naturalWidth>0)`,
    );
    fs.writeFileSync(
      path.join(artifacts, 'wmp11-albums.png'),
      Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
    );
    await click('.album-tile');
    assert.ok(
      await c.evaluate(
        `!!document.querySelector('.album-detail-header') && document.querySelectorAll('.library-track').length>=1`,
      ),
    );
    await click('[data-command="view-back"]');
    assert.ok(await c.evaluate(`!!document.querySelector('.album-tile')`));
    await click('[data-command="view-forward"]');
    assert.ok(
      await c.evaluate(`!!document.querySelector('.album-detail-header')`),
    );
    await play(2);
    await click('[data-now-display="artwork"]');
    await c.until(`document.querySelector('#now-artwork img')?.naturalWidth>0`);
    assert.ok(
      await c.evaluate(
        `!document.getElementById('now-artwork').hidden && __ui().frame===null && __ui().timer===null && __ui().engine.subscribers.size===0 && !__ui().engine.paused`,
      ),
    );
    fs.writeFileSync(
      path.join(artifacts, 'wmp11-album-art.png'),
      Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
    );
    await click('#visual-menu-toggle');
    await click('#visual-presets [aria-checked="true"]');
    assert.ok(
      await c.evaluate(`document.getElementById('now-artwork').hidden`),
    );
    await c.until(`__ui().level.freq[0].some(x=>x>0)`);
    await select('12');
    await click('[data-view="library"]');
    assert.equal(
      await c.evaluate(
        `getComputedStyle(document.querySelector('.wmp12-library-tools')).display`,
      ),
      'flex',
    );
    assert.equal(
      await c.evaluate(`document.querySelector('.task-tabs')`),
      null,
    );
    await click('[data-library-group="album"]');
    assert.ok(
      await c.evaluate(`document.querySelectorAll('.album-tile').length>=1`),
    );
    await click('.album-tile');
    await click('[data-command="view-back"]');
    assert.ok(await c.evaluate(`!!document.querySelector('.album-tile')`));
    fs.writeFileSync(
      path.join(artifacts, 'wmp12-albums.png'),
      Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
    );
    await click('[aria-label="Switch to Now Playing"]');
    assert.equal(
      await c.evaluate(
        `getComputedStyle(document.querySelector('.wmp12-library-tools')).display`,
      ),
      'none',
    );
    assert.equal(
      await c.evaluate(
        `getComputedStyle(document.querySelector('.tabbed-list')).display`,
      ),
      'none',
    );
    await c.evaluate(
      `document.getElementById('visual-stage').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))`,
    );
    assert.ok(
      await c.evaluate(
        `document.querySelector('.wmp12-now-options details').open`,
      ),
    );
    await click('.wmp12-now-options [data-now-display="artwork"]');
    assert.ok(
      await c.evaluate(
        `!document.querySelector('.wmp12-now-options details').open && document.getElementById('visual-menu').hidden && !document.getElementById('now-artwork').hidden && !__ui().canDraw && !__ui().unsubscribe && __ui().frame===null && __ui().timer===null`,
      ),
    );
    fs.writeFileSync(
      path.join(artifacts, 'wmp12-artwork.png'),
      Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
    );
    await click('.wmp12-now-options [data-now-display="visualization"]');
    await c.until(`__ui().active && __ui().level.freq[0].some(x=>x>0)`);
    await click('.wmp12-now-options [data-command="settings"]');
    assert.ok(
      await c.evaluate(
        `document.getElementById('visual-settings').open && getComputedStyle(document.querySelector('.visual-toolbar')).display!=='none'`,
      ),
    );
    await c.evaluate(`document.getElementById('visual-settings').open=false`);
    await click('[aria-label="Switch to Library"]');
    assert.ok(
      await c.evaluate(`!document.getElementById('library-view').hidden`),
    );
    await click('[data-view="now"]');
    // Unrestricted effects retain their exact live engine through generation switching.
    await change('visual-scope', 'all');
    await change('mode', 'legacy:bars');
    await c.evaluate(`window.__originalEngine=__ui().legacy`);
    for (const id of ['7', '10', '11', '12', '8', '9']) {
      await select(id);
      assert.ok(await c.evaluate(`__ui().legacy===__originalEngine`));
    }
    // Reasonable-size layout and fullscreen across all six presentations.
    await c.send('Emulation.setDeviceMetricsOverride', {
      width: 760,
      height: 560,
      deviceScaleFactor: 1,
      mobile: false,
    });
    for (const id of ['7', '8', '9', '10', '11', '12']) {
      await select(id);
      await click('[data-view="library"]');
      assert.ok(
        await c.evaluate(
          `document.getElementById('library-view').getBoundingClientRect().bottom<=document.getElementById('seek').getBoundingClientRect().top+1`,
        ),
      );
      fs.writeFileSync(
        path.join(artifacts, `wmp${id}-small.png`),
        Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'),
      );
      await click('[data-view="now"]');
      await click('#fullscreen');
      await c.until(
        `!!document.fullscreenElement && !document.getElementById('fullscreen').disabled`,
      );
      await c.delay(1500);
      await click('#fullscreen');
      await c.until(
        `!document.fullscreenElement && !document.getElementById('fullscreen').disabled`,
      );
      await c.delay(500);
    }
    await c.send('Emulation.clearDeviceMetricsOverride');
    await select('12');
    await click('[data-library-group="album"]');
    await c.send('Page.reload');
    await c.delay(800);
    await c.until(`!!document.getElementById('generation')`);
    assert.equal(
      await c.evaluate(`document.getElementById('generation').value`),
      '12',
    );
    await click('[data-view="library"]');
    assert.equal(
      await c.evaluate(
        `document.querySelector('[data-library-heading]').textContent`,
      ),
      'Albums',
    );
    assert.deepEqual(await c.evaluate(`__generationTest.errors`), []);
    assert.deepEqual(c.errors, []);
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
