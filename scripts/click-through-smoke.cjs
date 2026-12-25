// Development Electron only: places a pretend cursor from the main process, so your
// own pointer never moves, and checks which clicks the window lets through.
const assert = require('node:assert/strict');
const { connectMain, connectPlayer } = require('./cdp.cjs');
async function main() {
  const native = await connectMain();
  const c = await connectPlayer();
  try {
    await c.until("!!document.getElementById('generation')");
    await native.evaluate(`(()=>{
      const { BrowserWindow, screen } = process.mainModule.require('electron');
      const w = BrowserWindow.getAllWindows()[0];
      const test = globalThis.__click = { calls: 0, at: { x: 0, y: 0 } };
      // Bounds are read per call, so the pretend cursor follows the window.
      screen.getCursorScreenPoint = () => {
        const b = w.getContentBounds();
        return { x: b.x + (test.at.x < 0 ? b.width : 0) + test.at.x, y: b.y + (test.at.y < 0 ? b.height : 0) + test.at.y };
      };
w.setIgnoreMouseEvents = () => { test.calls++; };
    })()`);
    // The quiet window always ignores the mouse, so read what the page decided.
    const ignoring = async (x, y) => {
      await native.evaluate(`__click.at={x:${x},y:${y}};undefined`);
      await c.delay(150);
      return c.evaluate(
        "document.querySelector('.player').dataset.clickThrough==='true'",
      );
    };
    const select = async (id) => {
      await c.evaluate(
        `(()=>{const e=document.getElementById('generation');e.value='${id}';e.dispatchEvent(new Event('change'))})()`,
      );
      await c.delay(700);
    };
    const check = async (x, y, expected, label) =>
      assert.equal(await ignoring(x, y), expected, label);
    await select('8');
    // Negative offsets count from the right or bottom edge.
    await check(300, 300, false, 'screen');
    await check(30, 8, true, 'above the task list');
    await check(400, 5, true, 'above the silver bar');
    await check(400, 28, false, 'silver bar');
    await check(-60, 5, false, 'playlist tab');
    await check(20, -30, true, 'below the task list');
    await check(86, -52, false, 'blue frame around the screen corner');
    await check(-200, -10, true, 'below the silver edge');
    await check(-5, -36, false, 'resize corner');
    await check(200, -20, false, 'playback controls');
    await check(-200, -2, true, 'window edge with nothing drawn');
    // Switching version fills the space under a pointer that hasn't moved.
    await check(20, -30, true, 'below the task list again');
    await select('9');
    await check(20, -30, false, 'version 9 fills its window');
    for (const id of ['7', '9', '10', '11', '12']) {
      await select(id);
      await check(300, 300, false, `version ${id} middle`);
      await check(300, 2, false, `version ${id} top edge`);
    }
    await select('10');
    await check(0, 0, true, 'outside a rounded corner');
    // A drag from another app can cross the player without ever reporting its release.
    await c.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: 300,
      y: 300,
      button: 'left',
      buttons: 1,
    });
    await check(300, 300, false, 'middle after a passing drag');
    await check(0, 0, true, 'corner after a passing drag');
    // A drag that began on the player keeps the mouse until it ends.
    const drag = { x: 300, y: 300, button: 'left', clickCount: 1 };
    await check(300, 300, false, 'before a drag');
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...drag });
    await check(0, 0, false, 'during a drag');
    await c.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      ...drag,
    });
    await check(1, 0, true, 'after a drag');
    // A reloaded page is told where the pointer is, even if it hasn't moved.
    await c.send('Page.reload');
    await c.delay(700);
    await c.until("!!document.getElementById('generation')");
    await check(1, 0, true, 'after a reload');
    // An open menu or dialog is clickable even where it overhangs the outline.
    await select('8');
    await c.evaluate(
      "document.querySelector('[data-command=equalizer]').click()",
    );
    await check(300, 300, false, 'dialog');
    assert.ok(
      (await native.evaluate('__click.calls')) > 5,
      'decisions reach the window',
    );
    assert.deepEqual(c.errors, []);
    console.log(
      'Empty areas pass clicks through; everything drawn stays clickable',
    );
  } finally {
    c.close();
    native.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
