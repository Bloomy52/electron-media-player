// Dedicated Electron profile; keyboard, dismissal and command behavior of the menus.
const assert = require('node:assert/strict');
const { connectPlayer } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  const key = async (name) => {
    for (const type of ['keyDown', 'keyUp'])
      await c.send('Input.dispatchKeyEvent', { type, key: name, code: name });
  };
  const open = () => c.evaluate(`document.querySelectorAll('.menu').length`);
  const focused = () => c.evaluate('document.activeElement.textContent.trim()');
  const click = (selector) =>
    c.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  try {
    await c.send('Page.reload');
    await c.delay(600);
    await c.until('!!document.getElementById("generation")');
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    for (const generation of ['7', '8', '9', '10', '11', '12']) {
      await c.evaluate(
        `(()=>{const e=document.getElementById('generation');e.value='${generation}';e.dispatchEvent(new Event('change'))})()`,
      );
      await click('[data-view=library]');
      // Version 12 resizes its window here, and resizing closes menus.
      await c.delay(500);
      const trigger = '[data-menu=versions]';
      await c.evaluate(`document.querySelector('${trigger}').focus()`);
      await key('ArrowDown');
      assert.equal(await open(), 1);
      assert.equal(await focused(), 'Version 7 / 7.1');
      await key('End');
      assert.equal(await focused(), 'Version 12');
      await key('ArrowDown');
      assert.equal(await focused(), 'Version 7 / 7.1');
      await key('ArrowUp');
      assert.equal(await focused(), 'Version 12');
      await key('Home');
      assert.equal(await focused(), 'Version 7 / 7.1');
      await key('Escape');
      assert.equal(await open(), 0);
      assert.equal(
        await c.evaluate('document.activeElement.dataset.menu'),
        'versions',
        'Escape returns focus',
      );
      // The same button closes its own menu; another button replaces it.
      await click(trigger);
      await click(trigger);
      assert.equal(await open(), 0);
      await click(trigger);
      await click('[data-menu=families]');
      assert.equal(await open(), 1);
      assert.equal(
        await c.evaluate(
          `document.querySelectorAll('[data-menu].open').length`,
        ),
        1,
      );
      await key('Tab');
      assert.equal(await open(), 0, 'Tab leaves the menu');
      await click(trigger);
      await c.evaluate('window.dispatchEvent(new Event("blur"))');
      assert.equal(await open(), 0, 'window blur dismisses menus');
      // The preset flyout and the menus never show together.
      await click('[data-menu=families]');
      await click('.menu [data-command=visualizations]');
      assert.equal(await open(), 0);
      assert.equal(
        await c.evaluate('document.getElementById("visual-menu").hidden'),
        false,
      );
      await c.evaluate(
        `document.querySelector('[data-menu]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));document.querySelector('[data-menu]').click()`,
      );
      assert.equal(
        await c.evaluate('document.getElementById("visual-menu").hidden'),
        true,
      );
      await key('Escape');
      // Submenus open with Right and close with Left.
      const nested = await c.evaluate(
        `document.querySelector('[data-menu=all],[data-menu=now-playing],[data-menu=view]').dataset.menu`,
      );
      await click(`[data-menu="${nested}"]`);
      await c.evaluate(
        `document.querySelector('.menu > li > button[aria-haspopup]').focus()`,
      );
      await key('ArrowRight');
      assert.equal(
        await c.evaluate(
          `document.activeElement.closest('ul').parentElement.className`,
        ),
        'sub',
      );
      await key('ArrowLeft');
      assert.equal(
        await c.evaluate(`document.activeElement.closest('ul').className`),
        'menu',
      );
      await key('Escape');
      assert.equal(await open(), 0);
      // Version 12's visualization has a context menu of its own.
      if (generation === '12') {
        await click('[data-view=now]');
        await c.delay(500);
        await c.evaluate(
          'document.getElementById("visual-stage").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}))',
        );
        assert.equal(await open(), 1);
        await click('.menu [data-now-display=artwork]');
        assert.equal(await open(), 0);
        assert.equal(
          await c.evaluate(
            'document.querySelector(".player").dataset.nowDisplay',
          ),
          'artwork',
        );
      }
      console.log(
        `${generation}: keyboard, focus, dismissal and popup coordination passed`,
      );
    }
    // The Repeat button steps through its modes and shows Repeat 1 in every version.
    for (const id of ['7', '8', '9', '10', '11', '12']) {
      await c.evaluate(
        `(()=>{const e=document.getElementById('generation');e.value='${id}';e.dispatchEvent(new Event('change'));document.querySelector('[data-view=library]').click()})()`,
      );
      await c.delay(500);
      for (const [mode, icon, pressed] of [
        ['all', 'repeat', 'true'],
        ['one', 'repeatOne', 'true'],
        ['off', 'repeat', 'false'],
      ]) {
        await click('[data-command=repeat]');
        assert.deepEqual(
          await c.evaluate(
            "(()=>{const b=document.querySelector('[data-command=repeat]');return [document.getElementById('repeat').value,b.firstElementChild.dataset.icon,b.getAttribute('aria-pressed'),b.checkVisibility()]})()",
          ),
          [mode, icon, pressed, true],
        );
      }
    }
    // Version 12's small Now Playing window keeps Shuffle and Repeat too.
    await click('[data-view=now]');
    await c.delay(500);
    assert.equal(
      await c.evaluate(
        "['shuffle','repeat'].every(name=>document.querySelector(`[data-command=${name}]`).checkVisibility())",
      ),
      true,
    );
    // A menu bar moves between neighbours with Left and Right.
    await c.evaluate(
      `(()=>{const e=document.getElementById('generation');e.value='7';e.dispatchEvent(new Event('change'))})()`,
    );
    await c.delay(500);
    await click('[data-menu=file]');
    await key('ArrowLeft');
    assert.equal(await focused(), 'Player help');
    await key('ArrowRight');
    assert.equal(await focused(), 'Open…');
    await key('Escape');
    // Changing version from the menu keeps the menus usable.
    await click('[data-menu=versions]');
    await click('.menu [data-version="10"]');
    assert.equal(
      await c.evaluate(`document.querySelector('.player').dataset.generation`),
      '10',
    );
    assert.equal(
      await c.evaluate('document.activeElement.dataset.menu'),
      'versions',
    );
    // Commands that lead to the Options window open the right page.
    for (const [command, page] of [
      ['equalizer', 'equalizer'],
      ['playback-options', 'playback'],
    ]) {
      await click(`[data-command="${command}"]`);
      assert.equal(
        await c.evaluate(
          `document.querySelector('#options-dialog[open] [aria-selected=true]').dataset.optionsTab`,
        ),
        page,
      );
      await click('.options-actions [data-options-close]');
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
