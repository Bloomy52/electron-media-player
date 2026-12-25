// Dedicated Electron profile; checks every menu item of every version with a real pointer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { connectPlayer } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  const artifacts = fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-menus-'));
  // Every visible popup button must be on screen and not covered by anything.
  const reachable = `[...document.querySelectorAll('.menu button')].filter(b=>b.checkVisibility()).filter(b=>{const r=b.getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}).map(b=>b.textContent)`;
  try {
    // The longest name allowed must not push the Playlists menu off the window.
    await c.evaluate(`musicLibrary.playlist('W'.repeat(100),[])`);
    await c.send('Page.reload');
    await c.delay(600);
    await c.until("!!document.getElementById('generation')");
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    for (const [width, height] of [
      [1200, 820],
      [700, 545],
    ]) {
      await c.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      for (const generation of ['7', '8', '9', '10', '11', '12']) {
        await c.evaluate(
          `(()=>{const e=document.getElementById('generation');e.value='${generation}';e.dispatchEvent(new Event('change'));document.querySelector('[data-view=library]').click()})()`,
        );
        await c.delay(150);
        for (const view of ['now', 'library']) {
          await c.evaluate(
            `document.querySelector('[data-view=${view}]').click()`,
          );
          await c.delay(150);
          await c.evaluate(
            "document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'m',ctrlKey:true,bubbles:true}))",
          );
          assert.equal(
            await c.evaluate(
              "document.querySelectorAll('.menu').length===1&&document.querySelector('[data-menu].open').checkVisibility()",
            ),
            true,
            `${generation} ${view}: Ctrl+M opens a menu from a visible button`,
          );
          await c.evaluate(
            "document.dispatchEvent(new PointerEvent('pointerdown'))",
          );
        }
        const count = await c.evaluate(
          `[...document.querySelectorAll('[data-menu]')].filter(b=>b.checkVisibility()).map((b,i)=>b.dataset.menuTest=i).length`,
        );
        assert.ok(count > 0);
        for (let index = 0; index < count; index++) {
          const trigger = `[data-menu-test="${index}"]`;
          const point = await c.evaluate(
            `(()=>{const e=document.querySelector('${trigger}'),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:e.contains(document.elementFromPoint(x,y))}})()`,
          );
          assert.ok(point.hit, `${generation} ${trigger} is clickable`);
          for (const type of ['mousePressed', 'mouseReleased'])
            await c.send('Input.dispatchMouseEvent', {
              type,
              x: point.x,
              y: point.y,
              button: 'left',
              clickCount: 1,
            });
          assert.equal(
            await c.evaluate(`document.querySelectorAll('.menu').length`),
            1,
            `${generation} ${trigger} opens one menu`,
          );
          assert.deepEqual(await c.evaluate(reachable), []);
          // Open each submenu in turn, and one level further down.
          const problems = await c.evaluate(
            `(()=>{const bad=[];const walk=(list,depth)=>{for(const b of list.querySelectorAll(':scope > li > button[aria-haspopup]')){b.click();const sub=b.nextElementSibling,r=sub.getBoundingClientRect();if(sub.hidden||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)bad.push(b.textContent);for(const item of sub.querySelectorAll(':scope > li > button')){const q=item.getBoundingClientRect();if(!item.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2)))bad.push(b.textContent+' > '+item.textContent)}walk(sub,depth+1)}};walk(document.querySelector('.menu'),0);return bad})()`,
          );
          assert.deepEqual(problems, [], `${generation} ${trigger}`);
          if (index === 0) {
            const image = await c.send('Page.captureScreenshot');
            fs.writeFileSync(
              path.join(artifacts, `menu-${generation}-${width}.png`),
              Buffer.from(image.data, 'base64'),
            );
          }
          await c.evaluate(
            `document.dispatchEvent(new PointerEvent('pointerdown'))`,
          );
          assert.equal(
            await c.evaluate(`document.querySelectorAll('.menu').length`),
            0,
          );
        }
        console.log(
          `${generation} at ${width}×${height}: ${count} menus open, fit and dismiss`,
        );
      }
    }
    assert.deepEqual(c.errors, []);
    console.log(`Screenshots: ${artifacts}`);
  } finally {
    await c.send('Emulation.clearDeviceMetricsOverride');
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
