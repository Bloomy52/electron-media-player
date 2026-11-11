const assert = require('node:assert/strict');
const { connectPlayer } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  const opened = `document.querySelectorAll('.menubar details[open],.historical-menubar details[open],.task-tabs details[open],.wmp12-library-tools details[open],.wmp12-now-options details[open]').length`;
  const key = async (key, code = key, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp'])
      await c.send('Input.dispatchKeyEvent', { type, key, code, modifiers });
  };
  async function click(selector) {
    const point = await c.evaluate(
      `(()=>{const e=document.querySelector(${JSON.stringify(selector)});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()`,
    );
    assert.ok(point.hit, `${selector} is visible and clickable`);
    for (const type of ['mousePressed', 'mouseReleased'])
      await c.send('Input.dispatchMouseEvent', {
        type,
        x: point.x,
        y: point.y,
        button: 'left',
        clickCount: 1,
      });
  }
  try {
    await c.send('Page.reload');
    await c.delay(600);
    await c.until('!!document.getElementById("generation")');
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    for (const generation of ['7', '8', '9', '10', '11', '12']) {
      await c.evaluate(
        `(()=>{const e=document.getElementById('generation');e.value='${generation}';e.dispatchEvent(new Event('change'));if('${generation}'==='12')document.querySelector('[data-view=library]').click();const bar=document.querySelector('.historical-menubar');if(bar)bar.hidden=false})()`,
      );
      const bar = generation === '8' ? '.menubar' : '.historical-menubar';
      const help = `${bar} details:last-child`;
      await click(`${help} summary`);
      await c.until(`${opened}===1`);
      // Every menu item must be on screen and above neighboring controls.
      const summaries = await c.evaluate(
        `JSON.stringify([...document.querySelectorAll('.menubar details,.historical-menubar details,.task-tabs details,.wmp12-library-tools details')].filter(e=>e.querySelector('summary').getBoundingClientRect().width).map((e,i)=>{e.dataset.menuTest=i;return '[data-menu-test="'+i+'"]'}))`,
      );
      for (const menu of JSON.parse(summaries)) {
        await c.evaluate(`document.querySelector('${menu}').open=false`);
        await click(`${menu} summary`);
        await c.delay(30);
        assert.equal(
          await c.evaluate(
            `(()=>{const p=document.querySelector('${menu} .menu-popup'),r=p.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&[...p.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})})()`,
          ),
          true,
          `${generation} ${menu}: all items reachable`,
        );
      }
      await c.evaluate(`document.querySelector('${help}').open=false`);
      await click(`${help} summary`);
      await key('ArrowDown');
      assert.equal(
        await c.evaluate('document.activeElement.textContent.trim()'),
        'Player help',
      );
      await key('End');
      assert.equal(
        await c.evaluate('document.activeElement.dataset.command'),
        'about',
      );
      await key('Home');
      assert.equal(
        await c.evaluate('document.activeElement.textContent.trim()'),
        'Player help',
      );
      await key('ArrowUp');
      assert.equal(
        await c.evaluate('document.activeElement.dataset.command'),
        'about',
      );
      await key('Escape');
      assert.equal(await c.evaluate(opened), 0);
      assert.equal(
        await c.evaluate(
          `document.activeElement===document.querySelector('${help} summary')`,
        ),
        true,
      );
      await key('ArrowDown');
      await key('ArrowRight');
      assert.equal(
        await c.evaluate(
          `document.activeElement===document.querySelector('${bar} summary')`,
        ),
        true,
      );
      assert.equal(await c.evaluate(opened), 1);
      await key('Escape');
      await click(`${help} summary`);
      await key('Tab');
      await key('Tab');
      await key('Tab');
      assert.equal(
        await c.evaluate(opened),
        0,
        'Tab leaves and dismisses Help',
      );
      await click(`${help} summary`);
      await click(`${help} [data-command=help],${help} #help`);
      assert.equal(await c.evaluate(opened), 0);
      assert.equal(
        await c.evaluate(
          `document.activeElement===document.querySelector('${help} summary')`,
        ),
        true,
      );
      if (['10', '11'].includes(generation)) {
        await click('.task-tabs .task-split:nth-child(2) summary');
        await click(
          '.task-tabs .task-split:nth-child(2) [data-library-group=artist]',
        );
        assert.equal(
          await c.evaluate(opened),
          0,
          'Library category selection dismisses submenu',
        );
      }
      await c.send('Emulation.setDeviceMetricsOverride', {
        width: 640,
        height: 520,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await click(`${help} summary`);
      await c.delay(30);
      assert.equal(
        await c.evaluate(
          `(()=>{const r=document.querySelector('${help} .menu-popup').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()`,
        ),
        true,
        'small-window popup stays in viewport',
      );
      await c.send('Emulation.setDeviceMetricsOverride', {
        width: 760,
        height: 560,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await c.delay(30);
      assert.equal(
        await c.evaluate(
          `(()=>{const r=document.querySelector('${help} .menu-popup').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()`,
        ),
        true,
        'open popup follows resize',
      );
      await c.send('Emulation.clearDeviceMetricsOverride');
      await key('Escape');
      await click(`${help} summary`);
      await c.evaluate('window.dispatchEvent(new Event("blur"))');
      assert.equal(await c.evaluate(opened), 0, 'window blur dismisses menus');
      // Close menus in both directions, including keyboard/programmatic flyouts.
      await c.evaluate(
        `document.querySelector('[data-view=now]').click();document.getElementById('visual-menu-toggle').click()`,
      );
      assert.equal(await c.evaluate(opened), 0);
      if (generation !== '12') {
        await click(`${help} summary`);
        await c.until('document.getElementById("visual-menu").hidden');
        await c.evaluate(
          'document.getElementById("visual-menu-toggle").click()',
        );
        assert.equal(await c.evaluate(opened), 0);
      }
      await c.evaluate('document.getElementById("visual-menu-toggle").click()');
      if (generation === '12') {
        await click('.wmp12-now-options summary');
        await click('.wmp12-now-options [data-now-display=artwork]');
        assert.equal(await c.evaluate(opened), 0);
        assert.equal(
          await c.evaluate(
            'document.querySelector(".player").dataset.nowDisplay',
          ),
          'artwork',
        );
        // Right-clicking the visualization stage opens the same options menu.
        await c.evaluate(
          'document.getElementById("visual-stage").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}))',
        );
        await c.delay(30);
        assert.equal(await c.evaluate(opened), 1);
        await key('Escape');
        assert.equal(await c.evaluate(opened), 0);
      }
      console.log(
        `${generation}: pointer hit tests, keyboard navigation, focus, dismissal and popup coordination passed`,
      );
    }
    assert.deepEqual(c.errors, []);
  } finally {
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
