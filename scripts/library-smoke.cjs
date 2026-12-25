// Dedicated fixture profile only. Prepare with library-fixtures.mjs before launching Electron.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
async function main() {
  const root = process.argv[2] || '/private/tmp/wmp-m10-integration';
  const info = JSON.parse(
    fs.readFileSync(path.join(root, 'fixture-info.json'), 'utf8'),
  );
  const c = await connectPlayer();
  let hook;
  const report = { checks: [], formats: [] };
  const click = (id) =>
    c.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
  const change = (id, value, type = 'change') =>
    c.evaluate(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event(${JSON.stringify(type)},{bubbles:true}));})()`,
    );
  const snapshot = () => c.evaluate('musicLibrary.snapshot()');
  const refresh = () =>
    c.evaluate("document.getElementById('library-refresh').onclick()");
  const queue = async (name, ids) => {
    const saved = await c.evaluate(
      `musicLibrary.playlist(${JSON.stringify(name)},${JSON.stringify(ids)})`,
    );
    await refresh();
    await c.until(
      `Array.from(document.getElementById('saved-playlists').options).some(o=>o.value===${JSON.stringify(saved.id)})`,
    );
    await change('saved-playlists', saved.id);
    await click('playlist-load');
    await c.until(
      `document.querySelectorAll('#playlist li').length===${Math.min(150, ids.length)}`,
    );
    return saved;
  };
  try {
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const initial = await snapshot();
    assert.ok(
      initial.roots.includes(info.music),
      'Use only the generated dedicated fixture profile',
    );
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__m10={targets:[],contexts:[],filters:[],media:{},transitions:0,errors:[]};const E=EventTarget;window.EventTarget=class extends E{constructor(){super();__m10.targets.push(this);this.addEventListener('tracktransition',()=>__m10.transitions++);this.addEventListener('visualizationerror',e=>__m10.errors.push(e.detail))}};const A=AudioContext;window.AudioContext=class extends A{constructor(...args){super(...args);__m10.contexts.push(this)}createBiquadFilter(){const filter=super.createBiquadFilter();__m10.filters.push(filter);return filter}};const set=navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);navigator.mediaSession.setActionHandler=(action,handler)=>{__m10.media[action]=handler;set(action,handler)};window.__vis=()=>__m10.targets.find(x=>x.registry&&x.legacyCanvas);`,
    });
    await c.send('Page.reload');
    await c.delay(700);
    await c.until(
      "!!document.getElementById('library-refresh') && typeof __vis==='function' && !!__vis()",
    );
    await c.delay(300);
    await c.evaluate(
      "document.getElementById('media-keys').checked=false;document.getElementById('media-keys').dispatchEvent(new Event('change'))",
    );
    await c.evaluate(
      "document.getElementById('shuffle').checked=false;document.getElementById('shuffle').dispatchEvent(new Event('change'))",
    );
    await change('repeat', 'off');
    await refresh();
    await c.until(
      '(async()=>{const s=await musicLibrary.snapshot();return s.tracks.length>=14 && s.tracks.every(t=>!t.needsIndex)})()',
      60,
    );
    let state = await snapshot();
    assert.ok(state.tracks.some((t) => t.genre === 'Jazz'));
    assert.ok(state.tracks.some((t) => t.codec === 'alac'));
    assert.ok(state.tracks.some((t) => t.artworkMime));
    assert.ok(state.tracks.find((t) => t.name === 'corrupt.wma').error);
    assert.ok(state.tracks.some((t) => t.duplicateOf));
    const before = state.tracks.length;
    await refresh();
    assert.equal((await snapshot()).tracks.length, before);
    report.checks.push(
      'Folder scan, codec/genre/artwork indexing, corrupt-file errors, exact-copy duplicates, idempotent refresh',
    );
    const track = (name) => state.tracks.find((t) => t.name === name);
    const names = [
      'song.wav',
      'song.wma',
      'song.mp3',
      'song.flac',
      'song.ogg',
      'song.aac',
      'song.m4a',
      'song.aiff',
      'song.opus',
    ];
    await queue(
      'Formats',
      names.map((name) => track(name).id),
    );
    for (let index = 0; index < names.length; index++) {
      const id = track(names[index]).id;
      await c.evaluate(
        `document.querySelectorAll('#playlist .track-select')[${index}].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`,
      );
      await c.until(
        `__vis().engine.track?.id===${JSON.stringify(id)} && !__vis().engine.paused && __vis().engine.currentTime>.12 && __vis().level.freq[0].some(x=>x>0)`,
      );
      report.formats.push(
        await c.evaluate(
          `({name:${JSON.stringify(names[index])},codec:__vis().engine.track.codec,backend:__vis().engine.backend,position:__vis().engine.currentTime})`,
        ),
      );
      await c.evaluate('__m10.media.pause()');
      assert.equal(await c.evaluate('__vis().engine.paused'), true);
      assert.equal(
        await c.evaluate('navigator.mediaSession.playbackState'),
        'paused',
      );
    }
    await queue('Continuity', [track('long.wav').id]);
    await click('play');
    await c.until('__vis().engine.currentTime>.2 && !__vis().engine.paused');
    const source = await c.evaluate('__vis().engine.src');
    for (const generation of ['7', '8', '9', '10', '11', '12']) {
      const position = await c.evaluate('__vis().engine.currentTime');
      await change('generation', generation);
      await c.delay(60);
      assert.equal(await c.evaluate('__vis().engine.src'), source);
      assert.ok(
        await c.evaluate(
          `!__vis().engine.paused && __vis().engine.currentTime>=${position}-.1`,
        ),
      );
      await c.evaluate("document.querySelector('[data-view=library]').click()");
      assert.equal(
        await c.evaluate(
          "document.getElementById('library-folder').isConnected",
        ),
        true,
      );
      await c.send('Emulation.setDeviceMetricsOverride', {
        width: 760,
        height: 560,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await c
        .send('Page.captureScreenshot', { format: 'png' })
        .then((result) =>
          fs.writeFileSync(
            path.join(root, `library-${generation}.png`),
            Buffer.from(result.data, 'base64'),
          ),
        );
      await c.send('Emulation.clearDeviceMetricsOverride');
      await c.evaluate("document.querySelector('[data-view=now]').click()");
    }
    assert.equal(await c.evaluate('__m10.contexts.length'), 1);
    await c.evaluate(
      "const e=document.querySelector('#equalizer-bands input');e.value=6;e.dispatchEvent(new Event('input'));document.querySelector('[data-command=equalizer],[data-command=playback-options]').click()",
    );
    await c.delay(150);
    assert.ok(await c.evaluate('__m10.filters[0].gain.value>5.8'));
    assert.equal(await c.evaluate('__m10.filters.length'), 10);
    await click('equalizer-reset');
    assert.equal(await c.evaluate('__vis().engine.equalizerValues[0]'), 0);
    await c.evaluate('__m10.media.pause()');
    assert.equal(await c.evaluate('__vis().engine.paused'), true);
    await c.evaluate('__m10.media.play()');
    await c.until('!__vis().engine.paused');
    report.checks.push(
      'Nine actual codecs, audio-reactive spectrum, all-six playing continuity, real EQ filters, media-session actions',
    );
    const gapless = await queue('Gapless', [
      track('song.wma').id,
      track('song.aiff').id,
    ]);
    await click('play');
    await c.until(
      '__vis().engine.next && Atomics.load(new Int32Array(__vis().engine.next.buffer,0,8),2)>1000',
    );
    const transitions = await c.evaluate('__m10.transitions');
    await c.until(`__m10.transitions>${transitions}`, 10);
    assert.equal(
      await c.evaluate('__vis().engine.track.id'),
      track('song.aiff').id,
    );
    assert.equal(await c.evaluate('__vis().engine.backend'), 'pcm');
    await c.until('__vis().level.freq[0].some(x=>x>0)');
    await c.evaluate('__m10.media.pause()');
    await change('repeat', 'one');
    await change('saved-playlists', gapless.id);
    await click('playlist-load');
    await click('play');
    const repeated = await c.evaluate('__m10.transitions');
    await c.until(`__m10.transitions>${repeated}`, 10);
    assert.equal(
      await c.evaluate('__vis().engine.track.id'),
      track('song.wma').id,
    );
    await click('stop');
    await change('repeat', 'all');
    await change('saved-playlists', gapless.id);
    await click('playlist-load');
    await c.evaluate(
      "document.querySelectorAll('#playlist .track-select')[1].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))",
    );
    const wrapped = await c.evaluate('__m10.transitions');
    await c.until(`__m10.transitions>${wrapped}`, 10);
    assert.equal(
      await c.evaluate('__vis().engine.track.id'),
      track('song.wma').id,
    );
    await click('stop');
    await change('repeat', 'off');
    report.checks.push(
      'Real PCM gapless handoff, repeat-one and repeat-all, synchronized visualization after transition',
    );
    const savedQueue = await queue('Persistence', [
      track('long.wav').id,
      track('song.flac').id,
    ]);
    await c.evaluate(
      "document.getElementById('shuffle').checked=true;document.getElementById('shuffle').dispatchEvent(new Event('change'))",
    );
    await change('repeat', 'all');
    await c.delay(200);
    await c.send('Page.reload');
    await c.delay(700);
    await c.until(
      "document.querySelectorAll('#playlist li').length===2 && document.getElementById('shuffle').checked",
    );
    assert.equal(
      await c.evaluate("document.getElementById('repeat').value"),
      'all',
    );
    assert.equal(await c.evaluate('__vis().engine.paused'), true);
    state = await snapshot();
    assert.ok(state.playlists.some((p) => p.id === savedQueue.id));
    assert.equal(state.tracks.length, before);
    const removable = path.join(info.music, 'nested', 'duplicate.wav');
    const backup = fs.readFileSync(removable);
    fs.unlinkSync(removable);
    try {
      await refresh();
      assert.equal(
        (await snapshot()).tracks.find((t) => t.name === 'duplicate.wav')
          .missing,
        true,
      );
    } finally {
      fs.writeFileSync(removable, backup);
    }
    await refresh();
    await c.until(
      '(async()=>{const s=await musicLibrary.snapshot();return s.tracks.find(t=>t.name==="duplicate.wav").missing===false})()',
    );
    await change('catalog-group', 'genre');
    await change('catalog-search', 'Jazz', 'input');
    assert.ok(
      await c.evaluate(
        "document.getElementById('catalog-count').textContent.startsWith('6 tracks') || document.getElementById('catalog-count').textContent.match(/^[1-9]\\d* tracks/)!==null",
      ),
    );
    await change('catalog-search', '', 'input');
    await change('catalog-filter', 'duplicates');
    assert.ok(
      await c.evaluate(
        "parseInt(document.getElementById('catalog-count').textContent)>0",
      ),
    );
    await change('catalog-filter', 'all');
    report.checks.push(
      'Library/queue/playlist/settings persistence, missing-file restoration, genre search and duplicate filter',
    );
    const queueCount = await c.evaluate(
      'document.querySelectorAll("#playlist li").length',
    );
    await click('library-cancel');
    await dropFiles(c, [path.join(info.music, 'song.wav')]);
    await c.until(
      `document.querySelectorAll('#playlist li').length===${queueCount + 1}`,
    );
    await dropFiles(c, [path.join(info.music, 'song.wav')]);
    await c.delay(200);
    assert.equal(
      await c.evaluate('document.querySelectorAll("#playlist li").length'),
      queueCount + 1,
    );
    assert.equal((await snapshot()).tracks.length, before);
    report.checks.push(
      'Idle scan cancellation permits later file imports; repeated path import preserves catalog/queue identity',
    );
    await change('playlist-name', 'UI playlist smoke');
    await click('playlist-save');
    await c.until(
      '(async()=>{const s=await musicLibrary.snapshot();return s.playlists.some(p=>p.name==="UI playlist smoke")})()',
    );
    const uiList = (await snapshot()).playlists
      .filter((p) => p.name === 'UI playlist smoke')
      .at(-1);
    await c.until(
      `Array.from(document.getElementById('saved-playlists').options).some(o=>o.value===${JSON.stringify(uiList.id)})`,
    );
    await change('saved-playlists', uiList.id);
    await change('playlist-name', 'UI playlist renamed');
    await click('playlist-update');
    await c.until(
      `(async()=>{const s=await musicLibrary.snapshot();return s.playlists.find(p=>p.id===${JSON.stringify(uiList.id)})?.name==='UI playlist renamed'})()`,
    );
    await click('clear');
    await click('playlist-load');
    await c.until(
      `document.querySelectorAll('#playlist li').length===${queueCount + 1}`,
    );
    await click('playlist-append');
    await c.until(
      `document.querySelectorAll('#playlist li').length===${(queueCount + 1) * 2}`,
    );
    await click('playlist-delete');
    await c.until(
      `(async()=>{const s=await musicLibrary.snapshot();return !s.playlists.some(p=>p.id===${JSON.stringify(uiList.id)})})()`,
    );
    assert.equal((await snapshot()).tracks.length, before);
    const queueName = "document.querySelector('[data-queue-name]').textContent";
    assert.notEqual(await c.evaluate(queueName), 'Now Playing list');
    await click('catalog-play');
    await c.until(`${queueName}==='Now Playing list'`);
    await c.evaluate("document.querySelector('[data-view=library]').click()");
    await change('catalog-group', 'album');
    await c.until(
      'document.querySelector("#library-list .album-cover img")?.naturalWidth>0',
    );
    await c
      .send('Page.captureScreenshot', { format: 'png' })
      .then((result) =>
        fs.writeFileSync(
          path.join(root, 'library-artwork.png'),
          Buffer.from(result.data, 'base64'),
        ),
      );
    report.checks.push(
      'Saved playlist create/update/replace/append/delete through UI; persisted embedded artwork renders in album browser',
    );
    assert.deepEqual(c.errors, []);
    assert.deepEqual(await c.evaluate('__m10.errors'), []);
    fs.writeFileSync(
      path.join(root, 'report.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (hook)
      await c
        .send('Page.removeScriptToEvaluateOnNewDocument', {
          identifier: hook.identifier,
        })
        .catch((error) => console.error('Hook cleanup:', error.message));
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
