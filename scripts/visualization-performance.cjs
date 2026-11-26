// Dedicated packaged/dev performance check; restores preferences and clears the test playlist.
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
const music = require('./test-music.cjs');
(async () => {
  const c = await connectPlayer();
  const saved = await c.evaluate(`localStorage.getItem('wmp8-settings')`);
  let hook;
  try {
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__v=[];const E=EventTarget;window.EventTarget=class extends E{constructor(){super();__v.push(this)}};window.__visual=()=>__v.find(x=>x.registry&&x.legacyCanvas)`,
    });
    await c.send('Page.reload');
    await c.delay(800);
    await dropFiles(c, [
      process.env.WMP_TEST_MUSIC
        ? path.resolve(process.env.WMP_TEST_MUSIC)
        : music.wma(),
    ]);
    await c.until(`document.querySelector('#playlist .track-select')`);
    await c.evaluate(
      `document.querySelector('#playlist .track-select').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));`,
    );
    await c.until(`__visual().active`);
    console.log(
      await c.evaluate(
        `new Promise(resolve=>{const v=__visual();v.setGeneration('9');v.setScope('period');v.mode='legacy:battery';const times=[],render=v.legacy.render.bind(v.legacy);v.legacy.render=l=>{const t=performance.now(),s=render(l);times.push(performance.now()-t);return s};const start=v.engine.currentTime;setTimeout(()=>{const steady=times.slice(10).sort((a,b)=>a-b);resolve({frames:times.length,first10:times.slice(0,10),steady:{median:steady[Math.floor(steady.length*.5)],p95:steady[Math.floor(steady.length*.95)],max:steady.at(-1)},audioSeconds:v.engine.currentTime-start,debug:v.legacy.debug()})},5000)})`,
      ),
    );
  } finally {
    if (saved === null)
      await c.evaluate(`localStorage.removeItem('wmp8-settings')`);
    else
      await c.evaluate(
        `localStorage.setItem('wmp8-settings',${JSON.stringify(saved)})`,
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
