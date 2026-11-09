// Adds tiny valid PCM WAV fixtures only under the dedicated integration fixture folder.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { connectPlayer } = require('./cdp.cjs');
async function main() {
  const root = process.argv[2] || '/private/tmp/wmp-m10-integration';
  const info = JSON.parse(
    fs.readFileSync(path.join(root, 'fixture-info.json'), 'utf8'),
  );
  const bulk = path.join(info.music, 'bulk');
  fs.mkdirSync(bulk, { recursive: true });
  const wav = Buffer.alloc(44 + 320);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(320, 40);
  for (let i = 0; i < 160; i++)
    wav.writeInt16LE(Math.round(Math.sin(i * 0.2) * 8000), 44 + i * 2);
  for (let index = 0; index < 1000; index++)
    fs.writeFileSync(
      path.join(bulk, `bulk-${String(index).padStart(4, '0')}.wav`),
      wav,
    );
  const c = await connectPlayer();
  try {
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const state = await c.evaluate('musicLibrary.snapshot()');
    assert.ok(state.roots.includes(info.music), 'Dedicated profile required');
    await c.evaluate(
      "document.querySelector('[data-view=library]').click();document.getElementById('catalog-group').value='title';document.getElementById('catalog-group').dispatchEvent(new Event('change'));document.getElementById('catalog-filter').value='all';document.getElementById('catalog-filter').dispatchEvent(new Event('change'));document.getElementById('catalog-search').value='';document.getElementById('catalog-search').dispatchEvent(new Event('input'))",
    );
    await c.evaluate(
      'window.__scale={ticks:0,last:performance.now(),maxGap:0};window.__scaleTimer=setInterval(()=>{const now=performance.now();__scale.maxGap=Math.max(__scale.maxGap,now-__scale.last);__scale.last=now;__scale.ticks++},16)',
    );
    const start = Date.now();
    await c.evaluate("document.getElementById('library-refresh').onclick()");
    const scanMs = Date.now() - start;
    await c.until(
      '(async()=>{const s=await musicLibrary.snapshot();return s.tracks.length>=1014 && s.tracks.every(t=>!t.needsIndex)})()',
      120,
    );
    const report = {
      scanMs,
      indexingMs: Date.now() - start,
      ...(await c.evaluate(
        '({...__scale,rows:document.querySelectorAll("#library-list .track").length})',
      )),
      tracks: (await c.evaluate('musicLibrary.snapshot()')).tracks.length,
    };
    console.log(JSON.stringify(report));
    fs.writeFileSync(
      path.join(root, 'scale-report.json'),
      JSON.stringify(report, null, 2),
    );
    assert.ok(report.ticks > 10);
    assert.ok(report.maxGap < 1500, `Renderer stalled for ${report.maxGap} ms`);
    assert.ok(report.rows <= 150);
    assert.equal(report.tracks, 1014);
    const page = await c.evaluate(
      'document.querySelector("#library-list .library-page").textContent',
    );
    assert.ok(page.includes('Page 1 of 7'));
    await c.evaluate(
      'document.querySelectorAll("#library-list .library-page button")[1].click()',
    );
    assert.ok(
      (
        await c.evaluate(
          'document.querySelector("#library-list .library-page").textContent',
        )
      ).includes('Page 2 of 7'),
    );
    await c
      .send('Page.captureScreenshot', { format: 'png' })
      .then((result) =>
        fs.writeFileSync(
          path.join(root, 'large-library.png'),
          Buffer.from(result.data, 'base64'),
        ),
      );
    const cancelled = await c.evaluate(
      '(async()=>{let remove;remove=musicLibrary.onProgress(()=>{document.getElementById("library-cancel").click();remove();});return musicLibrary.scan(false,true);})()',
    );
    assert.equal(cancelled.cancelled, true);
    assert.equal(
      (await c.evaluate('musicLibrary.snapshot()')).tracks.some(
        (t) => t.missing,
      ),
      false,
    );
    await c.evaluate("document.getElementById('library-refresh').onclick()");
    await c.until(
      '(async()=>{const s=await musicLibrary.snapshot();return s.tracks.every(t=>!t.needsIndex)})()',
      120,
    );
    report.cancelResume = true;
    assert.deepEqual(c.errors, []);
    fs.writeFileSync(
      path.join(root, 'scale-report.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await c.evaluate('clearInterval(window.__scaleTimer)');
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
