// Run against a dedicated packaged player profile with remote debugging enabled.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
const music = require('./test-music.cjs');
const metadata = require('../package.json');
async function main() {
  const c = await connectPlayer();
  let hook;
  const results = [];
  try {
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: require('./audio-hooks.cjs'),
    });
    await c.send('Page.reload');
    await c.delay(700);
    await c.until('!!document.getElementById("generation")');
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await dropFiles(c, [(await music.loopWav()).file]);
    await c.until('!!__test.engine?.track');
    await c.evaluate('__test.engine.play()');
    await c.until('__test.engine.currentTime > .2');
    const epoch = await c.evaluate('__test.engine.epoch');
    for (const generation of ['7', '8', '9', '10', '11', '12']) {
      await c.evaluate(
        `(()=>{const s=document.getElementById('generation');s.value='${generation}';s.dispatchEvent(new Event('change'));document.querySelector('[data-view=library]').click();})()`,
      );
      // Version 12 resizes its window here, and resizing closes menus.
      await c.delay(500);
      await c.evaluate(
        `(()=>{[...document.querySelectorAll('[data-menu=help],[data-menu=all],[data-menu=now-playing]')].find(e=>e.checkVisibility()).click();const button=document.querySelector('.menu [data-command=about]');button.focus();button.click()})()`,
      );
      await c.until('document.getElementById("about-dialog").open');
      const info = await c.evaluate(
        `(()=>{const d=document.getElementById('about-dialog');return {text:d.textContent,generation:d.dataset.generation,modal:d.matches(':modal'),focused:d.contains(document.activeElement),copies:document.querySelectorAll('#about-dialog').length,values:[...d.querySelectorAll('dd')].map(e=>e.textContent)}})()`,
      );
      assert.equal(info.modal, true);
      assert.equal(info.focused, true);
      assert.equal(info.generation, generation);
      assert.equal(info.copies, 1);
      assert.equal(info.values[0], metadata.version);
      assert.ok(info.values.every((value) => /^\d+\./.test(value)));
      assert.ok(
        info.text.includes(
          `Electron Media Player ${generation === '7' ? '7 / 7.1' : generation}`,
        ),
      );
      assert.ok(info.text.includes('This software uses code of FFmpeg'));
      const before = await c.evaluate('__test.engine.currentTime');
      const mode = await c.evaluate('document.getElementById("mode").value');
      await c.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'F11',
        code: 'F11',
        windowsVirtualKeyCode: 122,
      });
      await c.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'F11',
        code: 'F11',
        windowsVirtualKeyCode: 122,
      });
      assert.equal(await c.evaluate('!!document.fullscreenElement'), false);
      assert.equal(
        await c.evaluate('document.getElementById("mode").value'),
        mode,
      );

      for (const key of ['Tab', 'Tab']) {
        await c.send('Input.dispatchKeyEvent', {
          type: 'keyDown',
          key,
          code: key === ' ' ? 'Space' : 'Tab',
          windowsVirtualKeyCode: key === ' ' ? 32 : 9,
        });
        await c.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key,
          code: key === ' ' ? 'Space' : 'Tab',
          windowsVirtualKeyCode: key === ' ' ? 32 : 9,
        });
        if (key !== ' ')
          assert.equal(
            await c.evaluate(
              'document.getElementById("about-dialog").contains(document.activeElement) || document.activeElement===document.body',
            ),
            true,
          );
      }
      const screenshot = await c.send('Page.captureScreenshot');
      fs.writeFileSync(
        `/private/tmp/wmp-about-${generation}.png`,
        Buffer.from(screenshot.data, 'base64'),
      );
      await c.delay(250);
      assert.equal(await c.evaluate('__test.engine.epoch'), epoch);
      assert.ok((await c.evaluate('__test.engine.currentTime')) > before);
      if (generation === '7' || generation === '9' || generation === '11') {
        await c.send('Input.dispatchKeyEvent', {
          type: 'keyDown',
          key: 'Escape',
          code: 'Escape',
          windowsVirtualKeyCode: 27,
        });
        await c.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key: 'Escape',
          code: 'Escape',
          windowsVirtualKeyCode: 27,
        });
      } else
        await c.evaluate(
          'document.querySelector("#about-dialog button").click()',
        );
      await c.until('!document.getElementById("about-dialog").open');
      await c.until('!!document.activeElement.dataset.menu');
      results.push(
        `${generation}: metadata, modal, focus, dismissal and continuous playback passed`,
      );
    }
    assert.deepEqual(c.errors, []);
    console.log(results.join('\n'));
  } finally {
    if (hook)
      await c.send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
