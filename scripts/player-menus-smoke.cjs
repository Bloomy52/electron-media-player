// Dedicated Electron profile; no music or native picker interaction required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { connectPlayer } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  const results = [];
  const openCount = `document.querySelectorAll('.historical-menubar details[open],.task-tabs details[open],.wmp12-library-tools details[open],.wmp12-now-options details[open]').length`;
  try {
    await c.send('Page.reload');
    await c.delay(600);
    await c.until("!!document.getElementById('generation')");
    await c.send('Page.bringToFront');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    for (const generation of ['7', '8', '9', '10', '11', '12']) {
      await c.evaluate(
        `(()=>{const e=document.getElementById('generation');e.value='${generation}';e.dispatchEvent(new Event('change'))})()`,
      );
      if (generation === '12')
        await c.evaluate(
          "document.querySelector('[data-view=library]').click()",
        );
      if (generation === '8') {
        results.push(
          '8: shared buttons retained; Help covered by menu-interaction-smoke.cjs',
        );
        continue;
      }
      await c.evaluate(
        `(()=>{const bar=document.querySelector('.historical-menubar');bar.hidden=false;bar.querySelectorAll('summary')[0].click()})()`,
      );
      assert.equal(await c.evaluate(openCount), 1);
      await c.evaluate(
        `document.querySelectorAll('.historical-menubar summary')[1].click()`,
      );
      assert.equal(await c.evaluate(openCount), 1);
      assert.equal(
        await c.evaluate(
          `document.querySelectorAll('.historical-menubar details')[0].open`,
        ),
        false,
      );
      await c.evaluate(
        `document.querySelectorAll('.historical-menubar summary')[1].click()`,
      );
      assert.equal(
        await c.evaluate(openCount),
        0,
        'same summary closes its menu',
      );
      await c.evaluate(
        `document.querySelectorAll('.historical-menubar summary')[0].click()`,
      );
      await c.evaluate(
        `document.querySelector('.historical-menubar [data-command=help]').click()`,
      );
      assert.equal(
        await c.evaluate(openCount),
        0,
        'direct bar command dismisses the menu',
      );
      await c.evaluate(
        `document.querySelectorAll('.historical-menubar summary')[0].click();document.getElementById('title').click()`,
      );
      assert.equal(
        await c.evaluate(openCount),
        0,
        'outside click dismisses the menu',
      );
      await c.evaluate(
        `document.querySelectorAll('.historical-menubar summary')[0].click();document.querySelector('.historical-menubar .menu-popup button').focus()`,
      );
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
      assert.equal(await c.evaluate(openCount), 0);
      assert.equal(
        await c.evaluate(
          `document.activeElement===document.querySelector('.historical-menubar summary')`,
        ),
        true,
      );
      await c.evaluate(
        `document.querySelectorAll('.historical-menubar details')[0].open=true`,
      );
      await c.delay(30);
      await c.evaluate(
        `document.querySelectorAll('.historical-menubar details')[1].open=true`,
      );
      await c.until(
        `document.querySelectorAll('.historical-menubar details')[1].open && (${openCount})===1`,
      );
      if (['10', '11', '12'].includes(generation)) {
        await c.evaluate(
          `document.querySelector('.historical-menubar summary').click()`,
        );
        const selector =
          generation === '12'
            ? '.wmp12-library-tools summary'
            : '.task-tabs summary';
        await c.evaluate(
          `document.querySelector(${JSON.stringify(selector)}).click()`,
        );
        assert.equal(
          await c.evaluate(openCount),
          1,
          'cross-bar menus are exclusive',
        );
      }
      await c.evaluate(
        `document.getElementById('title').click();document.querySelector('.historical-menubar summary').click()`,
      );
      assert.equal(
        await c.evaluate(
          `(()=>{const b=document.querySelector('.historical-menubar .menu-popup button');const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`,
        ),
        true,
        'popup is above sibling chrome',
      );
      const theme = await c.evaluate(
        `(()=>{const p=document.querySelector('.player'),m=document.querySelector('.historical-menubar .menu-popup');const probe=document.createElement('span');probe.style.color=getComputedStyle(p).getPropertyValue('--visual-menu-bg');p.append(probe);const expected=getComputedStyle(probe).color;probe.remove();return {background:getComputedStyle(m).backgroundColor,expected,font:getComputedStyle(m).fontFamily}})()`,
      );
      assert.equal(theme.background, theme.expected);
      const image = await c.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(
        `/private/tmp/player-menu-${generation}.png`,
        Buffer.from(image.data, 'base64'),
      );
      results.push(
        `${generation}: exclusive switching, toggle, outside/command/Escape dismissal, themed popup`,
      );
    }
    assert.deepEqual(c.errors, []);
    console.log(results.join('\n'));
  } finally {
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
