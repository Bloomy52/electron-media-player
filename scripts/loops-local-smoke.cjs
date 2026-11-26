const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
const music = require('./test-music.cjs');
async function main() {
  const song = await music.loopWav();
  const { startFrame, endFrameExclusive, sampleRate } = song.loop;
  const loopSeconds = (endFrameExclusive - startFrame) / sampleRate;
  const c = await connectPlayer();
  const { send, evaluate, until, delay } = c;
  let hook;
  const results = [];
  try {
    hook = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: require('./audio-hooks.cjs'),
    });
    await send('Page.reload');
    await delay(700);
    await until('!!window.__test && !!document.getElementById("repeat")');
    await evaluate("document.getElementById('clear').click()");
    await dropFiles(c, [song.file]);
    await until(
      `__test.engine?.track?.name===${JSON.stringify(song.name)} && !!__test.engine.loopMetadata`,
    );
    for (const route of ['native', 'pcm']) {
      const backend = loopSeconds < 0.1 ? 'pcm' : route;
      await evaluate(
        `(() => { const e=__test.engine; e.setLoopMode('embedded'); e.load({...e.track,forceWasm:${route === 'pcm'}},false); window.__realLoop={cycles:[],ended:0,transitions:0}; if(!e.__realInstalled){e.__realInstalled=true;e.addEventListener('loopcycle',()=>__realLoop.cycles.push({time:e.currentTime,wall:performance.now()}));e.addEventListener('ended',()=>__realLoop.ended++);e.addEventListener('tracktransition',()=>__realLoop.transitions++)} })()`,
      );
      await until('__test.engine.loopMetadata !== null');
      assert.deepEqual(await evaluate('__test.engine.loopMetadata'), {
        enabled: false,
        startFrame,
        endFrameExclusive,
        sampleRate,
        source: 'wav-smpl',
      });
      await evaluate('__test.engine.play()');
      await until(
        `!__test.engine.paused && __test.tapBlocks > 0 && __test.engine.backend === '${backend}'`,
      );
      const epoch = await evaluate('__test.engine.epoch');
      for (const generation of ['7', '8', '9', '10', '11', '12']) {
        await evaluate(
          `document.getElementById('generation').value='${generation}';document.getElementById('generation').dispatchEvent(new Event('change'))`,
        );
        assert.equal(await evaluate('__test.engine.epoch'), epoch);
        assert.equal(
          await evaluate('document.getElementById("repeat").value'),
          'embedded',
        );
      }
      await evaluate(
        `(()=>{__realLoop.cycles=[];__test.engine.seek(${Math.max(0, endFrameExclusive / sampleRate - Math.min(0.3, loopSeconds / 2))})})()`,
      );
      await until('__realLoop.cycles.length>=1');
      console.log(
        `${route} requested, ${backend} active: waiting one complete embedded region`,
      );
      await until('__realLoop.cycles.length>=2', Math.ceil(loopSeconds) + 15);
      const record = await evaluate(
        '({backend:__test.engine.backend,loop:__test.engine.loopMetadata,cycles:__realLoop.cycles,ended:__realLoop.ended,taps:__test.tapBlocks,buffered:__test.engine.bufferedFrames,contexts:__test.contexts.length})',
      );
      assert.equal(record.ended, 0);
      assert.equal(record.contexts, 1);
      assert.ok(record.taps > 0);
      const interval = (record.cycles[1].wall - record.cycles[0].wall) / 1000;
      const expected = loopSeconds;
      assert.ok(Math.abs(interval - expected) < 0.2);
      results.push({ ...record, interval, expected });
      console.log(JSON.stringify(results.at(-1)));
      await evaluate('__test.engine.pause()');
    }
    // Repeat Track must reach the boundary and resume the same queue occurrence.
    // A gapless PCM handoff reports tracktransition instead of ended.
    const repeatFrom = await evaluate(
      'Math.max(__test.engine.duration - 0.2, __test.engine.duration * 0.75)',
    );
    const repeatBefore = await evaluate(
      '({boundaries:__realLoop.ended+__realLoop.transitions,id:__test.engine.track.id,index:[...document.querySelectorAll("#playlist li")].findIndex(item=>item.querySelector(".current"))})',
    );
    await evaluate(
      `document.getElementById('repeat').value='one';document.getElementById('repeat').dispatchEvent(new Event('change'));__test.engine.seek(${repeatFrom});__test.engine.play()`,
    );
    await until(
      `__realLoop.ended+__realLoop.transitions>${repeatBefore.boundaries} && __test.engine.currentTime<${Math.min(1, repeatFrom)} && !__test.engine.paused`,
    );
    assert.equal(await evaluate('__test.engine.track.id'), repeatBefore.id);
    assert.equal(
      await evaluate(
        '[...document.querySelectorAll("#playlist li")].findIndex(item=>item.querySelector(".current"))',
      ),
      repeatBefore.index,
    );
    await evaluate(
      "document.getElementById('repeat').value='embedded';document.getElementById('repeat').dispatchEvent(new Event('change'));__test.engine.pause()",
    );
    await delay(400);
    await send('Page.reload');
    await delay(700);
    await until(
      `__test.engine?.track?.name===${JSON.stringify(song.name)} && !!__test.engine.loopMetadata`,
    );
    assert.equal(await evaluate('__test.engine.loopMode'), 'embedded');
    assert.equal(await evaluate('__test.engine.paused'), true);
    await evaluate('__test.engine.ensureGraph()');
    await evaluate('__test.engine.destroy()');
    await delay(200);
    assert.equal(await evaluate('__test.contexts[0]?.state'), 'closed');
    assert.equal(await evaluate('__test.engine.subscribers.size'), 0);
    assert.equal(await evaluate('__test.engine.loopTimer'), null);
    assert.deepEqual(c.errors, []);
    const artifacts = fs.mkdtempSync(
      path.join(os.tmpdir(), 'wmp-local-loops-'),
    );
    const report = path.join(artifacts, 'results.json');
    fs.writeFileSync(report, JSON.stringify(results, null, 2));
    console.log(`Loop results: ${report}`);
    console.log(
      'Real embedded markers, full cycles, all six interfaces, repeat track, persistence and cleanup passed',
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
