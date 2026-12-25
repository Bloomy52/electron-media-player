// Dedicated Electron profile; checks the player's own window frame.
const assert = require('node:assert/strict');
const { connectPlayer } = require('./cdp.cjs');
const { startingSize, windowSizes } = require('../src/window-bounds.cjs');
async function main() {
  const c = await connectPlayer();
  const size = () =>
    c.evaluate('({width:innerWidth,height:innerHeight,x:screenX,y:screenY})');
  // The page learns its new size a little late while another window covers it.
  const sized = ({ width, height }) =>
    c.until(`innerWidth===${width} && innerHeight===${height}`);
  const select = (id) =>
    c.evaluate(
      `(()=>{const e=document.getElementById('generation');e.value='${id}';e.dispatchEvent(new Event('change'))})()`,
    );
  const view = async (name) => {
    await c.evaluate(`document.querySelector('[data-view=${name}]').click()`);
    await c.delay(700);
  };
  const rejects = (expression) =>
    c.evaluate(`${expression}.then(()=>false,()=>true)`);
  try {
    await c.until("!!document.getElementById('generation')");
    await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    // A small display gets smaller windows, and may already be filled by the full one.
    const display = await c.evaluate(
      '({width:screen.availWidth,height:screen.availHeight})',
    );
    const full = startingSize(windowSizes.full, display);
    const compact = startingSize(windowSizes.compact, display);
    const maximized = `innerWidth>=${display.width}&&innerHeight>=${display.height}`;
    await select('8');
    await view('now');
    await sized(full);
    // The shaped window is see-through outside the drawn shell.
    assert.equal(
      await c.evaluate(
        "getComputedStyle(document.body).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(document.documentElement).backgroundColor==='rgba(0, 0, 0, 0)'",
      ),
      true,
    );
    // Window buttons follow the computer: left and close first on macOS only.
    const mac = await c.evaluate("playerWindow.platform==='darwin'");
    for (const id of ['7', '8', '9', '10', '11', '12']) {
      await select(id);
      await view('library');
      const buttons = await c.evaluate(
        "[...document.querySelectorAll('[data-command^=window-]')].map(e=>({name:e.dataset.command.slice(7),x:e.getBoundingClientRect().x,width:innerWidth}))",
      );
      const order = mac
        ? ['close', 'minimize', 'maximize']
        : ['minimize', ...(id === '8' ? [] : ['maximize']), 'close'];
      assert.deepEqual(
        buttons.map((button) => button.name),
        order,
      );
      assert.ok(
        buttons.every(({ x, width }) =>
          mac ? x < width / 4 : x > (width * 3) / 4,
        ),
      );
    }
    // Version 12's Now Playing has its own remembered size.
    await select('12');
    await view('now');
    await sized(compact);
    await view('library');
    await sized(full);
    // Each view keeps its own size when the other was shown while maximized.
    const toggle = () =>
      c.evaluate(
        "document.querySelector('[data-command=window-maximize]').click()",
      );
    await toggle();
    await c.until(maximized);
    await c.delay(700);
    await view('now');
    await toggle();
    await sized(compact);
    await toggle();
    await c.until(maximized);
    await c.delay(700);
    await view('library');
    await toggle();
    await sized(full);
    await view('now');
    await sized(compact);
    await select('9');
    await c.delay(700);
    await sized(full);
    // Maximize and restore through the drawn button.
    await c.evaluate(
      "document.querySelector('[data-command=window-maximize]').click()",
    );
    await c.until(maximized);
    // The shell is redrawn once the maximize animation settles.
    await c.until(
      "document.querySelector('.shell').getBoundingClientRect().width===innerWidth",
    );
    await c.delay(500);
    await c.evaluate(
      "document.querySelector('[data-command=window-maximize]').click()",
    );
    await sized(full);
    // The main process validates everything the page can ask for.
    assert.equal(await rejects("playerWindow.resizeStart('everything')"), true);
    assert.equal(await rejects('playerWindow.compact({})'), true);
    assert.equal(await rejects("playerWindow.resizeStart('se')"), false);
    await c.evaluate('playerWindow.resizeMove()');
    await c.evaluate('playerWindow.resizeEnd()');
    const last = await size();
    assert.ok(last.width >= 700 && last.height >= 545);
    assert.deepEqual(c.errors, []);
    console.log(
      'Window frame: transparent, compact Now Playing, maximize, restore and validated requests passed',
    );
  } finally {
    c.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
