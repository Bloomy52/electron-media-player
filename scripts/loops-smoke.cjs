const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  const { send, evaluate, until, delay } = c;
  const folder = path.resolve(
    process.env.WMP_LOOP_FIXTURES || '/private/tmp/wmp-loop-fixtures',
  );
  const names = [
    'loop.wav',
    'loop.aiff',
    'loop.flac',
    'loop.ogg',
    'loop.opus',
    'plain.wav',
    'tiny.wav',
    'long-loop.wav',
    'final.wav',
    'invalid.wav',
  ];
  const results = [];
  let hook;
  try {
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    hook = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: require('./audio-hooks.cjs'),
    });
    await send('Page.reload');
    await delay(700);
    await until('!!window.__test && !!document.getElementById("repeat")');
    await evaluate("document.getElementById('clear').click()");
    await dropFiles(
      c,
      names.map((n) => path.join(folder, n)),
    );
    await until(
      `document.querySelectorAll('#playlist li').length===${names.length}`,
      60,
    );
    for (let i = 0; i < names.length; i++) {
      await evaluate(
        `document.querySelectorAll('#playlist .track-select')[${i}].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`,
      );
      await until(
        `__test.engine?.track?.name===${JSON.stringify(names[i])} && !__test.engine.paused && __test.engine.currentTime>.05`,
      );
      await until(
        `__test.engine.loopMetadata !== null || __test.engine.loopWarnings.length>0 || ${JSON.stringify(names[i])}==='plain.wav'`,
      );
      if (['plain.wav', 'invalid.wav'].includes(names[i])) {
        await delay(100);
        assert.equal(await evaluate('__test.engine.loopMetadata'), null);
        assert.equal(
          await evaluate(
            'document.querySelector("#repeat [value=embedded]").disabled',
          ),
          true,
        );
        continue;
      }
      const routes = ['loop.aiff', 'tiny.wav'].includes(names[i])
        ? ['pcm']
        : ['native', 'pcm'];
      for (const route of routes) {
        await evaluate(
          `(() => { const e=__test.engine; e.setLoopMode('off'); const track={...e.track,forceWasm:${route === 'pcm'}}; e.load(track,false); window.__loop={cycles:[],ended:0,taps:0,nonzero:0}; if(!e.__loopInstalled){e.__loopInstalled=true;e.addEventListener('loopcycle',()=>{__loop.cycles.push({time:e.currentTime,wall:performance.now()})}); e.addEventListener('ended',()=>__loop.ended++); e.subscribePCM(p=>{__loop.taps++;if(p.data.some(x=>Math.abs(x)>.00001))__loop.nonzero++})} })()`,
        );
        await until('__test.engine.loopMetadata !== null');
        await evaluate(
          "document.getElementById('repeat').value='embedded';document.getElementById('repeat').dispatchEvent(new Event('change'));__test.engine.play()",
        );
        await until(
          `__test.engine.backend===${JSON.stringify(route)} && __test.engine.currentTime>.1`,
        );
        await until('__loop.cycles.length>=3', 25);
        assert.equal(await evaluate('__loop.ended'), 0);
        assert.ok(await evaluate('__loop.taps>0 && __loop.nonzero>0'));
        const state = await evaluate(
          `({name:__test.engine.track.name,route:__test.engine.backend,rate:__test.engine.context.sampleRate,cycles:__loop.cycles.slice(0,6),buffered:__test.engine.bufferedFrames,ring:__test.engine.buffer?.byteLength,warning:__test.engine.loopWarnings})`,
        );
        results.push(state);
        console.log(JSON.stringify(state));
        await evaluate('__test.engine.pause()');
        await delay(120);
        const paused = await evaluate('__test.engine.currentTime');
        await delay(200);
        assert.equal(await evaluate('__test.engine.currentTime'), paused);
        await evaluate('__test.engine.seek(.25);__test.engine.play()');
        await until('__test.engine.currentTime>.3');
        await evaluate('__test.engine.seek(4.5)');
        await until(
          '__test.engine.currentTime>=1 && __test.engine.currentTime<3.1',
        );
        await evaluate(
          "document.getElementById('repeat').value='off';document.getElementById('repeat').dispatchEvent(new Event('change'));__test.engine.seek(3.2)",
        );
        await until('__test.engine.currentTime>3.3');
        assert.equal(await evaluate('__test.engine.activeLoop'), null);
        await evaluate('__test.engine.pause()');
      }
    }
    assert.deepEqual(c.errors, []);
    fs.writeFileSync(
      path.join(folder, 'playback-results.json'),
      JSON.stringify(results, null, 2),
    );
    console.log(
      'Loop routes, intro, cycles, pause, seeks, disable, PCM taps and track changes passed',
    );
  } finally {
    await evaluate('__test.engine?.stop()').catch(() => {});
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
