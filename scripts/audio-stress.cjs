const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { connectPlayer, dropFiles, processSnapshot } = require('./cdp.cjs');
const music = require('./test-music.cjs');
async function main() {
  const client = await connectPlayer();
  const { send, evaluate, until, delay } = client;
  let hook;
  let saved;
  try {
    saved = await evaluate('localStorage.getItem("wmp8-settings")');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    hook = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: require('./audio-hooks.cjs'),
    });
    await send('Page.reload');
    await delay(500);
    await until('!!window.__test && !!document.getElementById("generation")');
    const fixture = process.env.WMP_TEST_MUSIC
      ? path.resolve(process.env.WMP_TEST_MUSIC)
      : music.wma();
    await dropFiles(client, [fixture]);
    await until('document.querySelectorAll("#playlist li").length===1');
    await evaluate('document.getElementById("play").click()');
    await until('__test.position?.frames>24000');
    const rate = await evaluate('__test.contexts[0].sampleRate');
    const initialUnderruns = await evaluate(
      'Atomics.load(new Int32Array(__test.source.buffer,0,8),6)',
    );
    const baseline = await processSnapshot();
    const baselineFrames = await evaluate('__test.position.frames');
    const wall = Date.now();
    // Stop before the song ends, or the progress check fails on a short WMA.
    const requested = Number(process.env.WMP_STRESS_SECONDS || 120);
    const remaining = Math.floor(
      (await evaluate('__test.engine.duration-__test.engine.currentTime')) - 2,
    );
    assert.ok(remaining >= 10, `${fixture} is too short for the stress test`);
    const seconds = Math.min(requested, remaining);
    if (seconds < requested)
      console.log(
        `Playing ${seconds}s instead of ${requested}s: that's all the song has left`,
      );
    let previousFrames = baselineFrames;
    for (let second = 0; second < seconds; second++) {
      await delay(1000);
      const currentFrames = await evaluate('__test.position.frames');
      assert.ok(
        currentFrames > previousFrames,
        `Playback stopped progressing at ${second}s: ${await evaluate('document.getElementById("status").textContent')}`,
      );
      previousFrames = currentFrames;
      assert.ok(
        await evaluate(
          'Atomics.load(new Int32Array(__test.source.buffer,0,8),2)<=__test.contexts[0].sampleRate*8',
        ),
      );
      if (second % 20 === 0)
        console.log(
          `Continuous playback ${second}/${seconds}s;`,
          await evaluate(
            '({frames:__test.position.frames,buffered:__test.position.buffered,underruns:Atomics.load(new Int32Array(__test.source.buffer,0,8),6)})',
          ),
        );
    }
    assert.equal(
      await evaluate(
        'Atomics.load(new Int32Array(__test.source.buffer,0,8),6)',
      ),
      initialUnderruns,
    );
    const after = await processSnapshot();
    const advanced =
      (await evaluate('__test.position.frames')) - baselineFrames;
    const elapsed = (Date.now() - wall) / 1000;
    assert.ok(
      Math.abs(advanced / rate - elapsed) < 0.5,
      'PCM sample clock tracks elapsed playback time',
    );
    console.log(
      'Process CPU seconds',
      after.map((p) => ({
        type: p.type,
        seconds:
          p.cpuTime -
          (baseline.find((b) => b.id === p.id)?.cpuTime || p.cpuTime),
      })),
    );
    console.log('Renderer heap', await send('Runtime.getHeapUsage'));
    await evaluate('document.getElementById("play").click()');
    await delay(150);
    const paused = await evaluate('__test.position.frames');
    await delay(1000);
    assert.equal(await evaluate('__test.position.frames'), paused);
    await evaluate('document.getElementById("play").click()');
    await evaluate(
      'for(let n=0;n<100;n++){document.getElementById("seek").value=100+(n%8)*100;document.getElementById("seek").dispatchEvent(new Event("input"))}',
    );
    await delay(1000);
    assert.ok(
      await evaluate('Number(document.getElementById("seek").value)>=390'),
    );
    for (let i = 0; i < 20; i++) {
      await evaluate(
        `document.getElementById('seek').value=${100 + (i % 6) * 100};document.getElementById('seek').dispatchEvent(new Event('input'))`,
      );
      await delay(30);
    }
    // End-of-track is based on consumed PCM, not the decoder finishing its prefetch.
    await evaluate(
      'document.getElementById("seek").value=997;document.getElementById("seek").dispatchEvent(new Event("input"))',
    );
    await until('__test.messages.some(m=>m.type==="ended")', 15);
    assert.equal(
      await evaluate(
        'document.getElementById("play").getAttribute("aria-label")',
      ),
      'Play',
    );
    await evaluate('document.getElementById("play").click()');
    await until(
      'document.getElementById("play").getAttribute("aria-label")==="Pause"',
    );
    const invalid = path.join(path.dirname(fixture), 'invalid.wma');
    if (fs.existsSync(invalid)) {
      await dropFiles(client, [invalid]);
      await until(
        'document.getElementById("status").classList.contains("error")',
      );
      assert.equal(
        await evaluate('document.querySelectorAll("#playlist li").length'),
        1,
      );
    }
    await evaluate('document.getElementById("clear").click()');
    await delay(200);
    console.log('Final decoder metrics', await evaluate('__test.metrics'));
    assert.ok(
      await evaluate('__test.workers.length-(__test.terminated||0)<=2'),
    );
    await dropFiles(client, [fixture]);
    await until('document.querySelectorAll("#playlist li").length===1');
    await evaluate('document.getElementById("play").click()');
    await until(
      'document.getElementById("play").getAttribute("aria-label")==="Pause"',
    );
    await evaluate('window.dispatchEvent(new Event("beforeunload"))');
    await until('__test.contexts[0].state==="closed"');
    assert.equal(
      await evaluate('__test.terminated'),
      await evaluate('__test.workers.length'),
    );
    assert.deepEqual(client.errors, []);
    console.log(
      'PASS continuous playback/timing, bounded prefetch, pause/resume, 100 rapid seeks, EOS, corrupt-file recovery and shutdown while decoding',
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
