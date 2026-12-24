const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  const { send, evaluate, until, delay } = c;
  let hook;
  const folder = '/private/tmp/wmp-loop-fixtures';
  try {
    hook = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: require('./audio-hooks.cjs'),
    });
    await send('Page.reload');
    await delay(700);
    await until('!!window.__test && !!document.getElementById("repeat")');
    await evaluate("document.getElementById('clear').click()");
    await dropFiles(
      c,
      ['plain.wav', 'loop.wav', 'tiny.wav', 'invalid.wav'].map((n) =>
        path.join(folder, n),
      ),
    );
    await until('document.querySelectorAll("#playlist li").length===4');
    await evaluate(
      "document.getElementById('repeat').value='off';document.getElementById('repeat').dispatchEvent(new Event('change'));document.querySelector('#playlist .track-select').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))",
    );
    await until(
      '__test.engine?.track?.name==="plain.wav" && !__test.engine.paused && __test.engine.currentTime>.05',
    );
    await evaluate('__test.engine.seek(__test.engine.duration-.1)');
    await until(
      '__test.engine.track.name==="loop.wav" && __test.engine.currentTime>.05',
    );
    await until('!!__test.engine.loopMetadata');
    assert.equal(
      await evaluate('__test.engine.activeLoop'),
      null,
      'Off ignores existing markers',
    );
    // The Repeat button offers the loop only while the song has one.
    const cycle = async (steps) => {
      const modes = [];
      for (let step = 0; step < steps; step++)
        modes.push(
          await evaluate(
            "(()=>{document.querySelector('[data-command=repeat]').click();return document.getElementById('repeat').value+' '+document.querySelector('[data-command=repeat]').firstElementChild.dataset.icon})()",
          ),
        );
      return modes;
    };
    const plainModes = ['all repeat', 'one repeatOne'];
    assert.deepEqual(await cycle(4), [
      ...plainModes,
      'embedded repeatLoop',
      'off repeat',
    ]);
    await evaluate(
      "document.getElementById('repeat').value='embedded';document.getElementById('repeat').dispatchEvent(new Event('change'));window.__policyCycles=0;__test.engine.addEventListener('loopcycle',()=>__policyCycles++);__test.engine.seek(2.9)",
    );
    await until('__policyCycles>0');
    await evaluate("document.getElementById('next').click()");
    await until(
      '__test.engine.track.name==="tiny.wav" && __test.engine.backend==="pcm" && __test.engine.currentTime>.1',
    );
    assert.equal(
      await evaluate('__test.engine.loopMetadata.endFrameExclusive'),
      44101,
    );
    await evaluate("document.getElementById('next').click()");
    await until(
      '__test.engine.track.name==="invalid.wav" && __test.engine.loopWarnings.length>0',
    );
    assert.equal(await evaluate('__test.engine.activeLoop'), null);
    assert.equal(
      await evaluate(
        'document.querySelector("#repeat [value=embedded]").disabled',
      ),
      true,
    );
    // The loop mode was left on, so the first click turns it off.
    assert.deepEqual(await cycle(4), [
      'off repeat',
      ...plainModes,
      'off repeat',
    ]);
    await evaluate(
      "document.getElementById('repeat').value='one';document.getElementById('repeat').dispatchEvent(new Event('change'))",
    );
    assert.equal(
      await evaluate('document.getElementById("repeat").value'),
      'one',
    );
    await delay(200);
    assert.equal(
      await evaluate(
        '(async () => (await window.musicLibrary.snapshot()).playback.loopMode)()',
      ),
      'off',
    );
    // Inspect the existing shared control in the two most different interfaces.
    for (const generation of ['7', '12']) {
      await evaluate(
        `document.getElementById('generation').value='${generation}';document.getElementById('generation').dispatchEvent(new Event('change'));__test.engine.pause()`,
      );
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(
        path.join(folder, `loop-panel-${generation}.png`),
        Buffer.from(shot.data, 'base64'),
      );
    }
    await evaluate(
      "document.getElementById('repeat').value='off';document.getElementById('repeat').dispatchEvent(new Event('change'))",
    );
    await dropFiles(c, [path.join(folder, 'corrupt.wav')]);
    await until('document.querySelectorAll("#playlist li").length===5');
    await evaluate(
      "document.querySelectorAll('#playlist .track-select')[4].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))",
    );
    await until(
      'document.getElementById("status").classList.contains("error")',
    );
    assert.equal(await evaluate('__test.engine.loopMetadata'), null);
    assert.deepEqual(c.errors, []);
    console.log(
      'Off EOF/queue transition, embedded boundary, manual next, automatic short-loop PCM fallback, invalid markers, selector state, persistence and corrupt audio passed',
    );
  } finally {
    if (hook)
      await send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
