// Dedicated Electron profile; checks the player's own window frame.
const assert = require('node:assert/strict');
const { connectPlayer } = require('./cdp.cjs');
async function main() {
  const c = await connectPlayer();
  const size = () =>
    c.evaluate('({width:innerWidth,height:innerHeight,x:screenX,y:screenY})');
  // The page learns its new size a little late while another window covers it.
  const sized = (width, height) =>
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
    await select('8');
    await view('now');
    await sized(1060, 740);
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
    await sized(400, 420);
    await view('library');
    await sized(1060, 740);
    // Each view keeps its own size when the other was shown while maximized.
    const toggle = () =>
      c.evaluate(
        "document.querySelector('[data-command=window-maximize]').click()",
      );
    await toggle();
    await c.until('innerWidth>1060');
    await c.delay(700);
    await view('now');
    await toggle();
    await sized(400, 420);
    await toggle();
    await c.until('innerWidth>1060');
    await c.delay(700);
    await view('library');
    await toggle();
    await sized(1060, 740);
    await view('now');
    await sized(400, 420);
    await select('9');
    await c.delay(700);
    await sized(1060, 740);
    // Maximize and restore through the drawn button.
    await c.evaluate(
      "document.querySelector('[data-command=window-maximize]').click()",
    );
    await c.until('innerWidth>1060');
    // The shell is redrawn once the maximize animation settles.
    await c.until(
      "document.querySelector('.shell').getBoundingClientRect().width===innerWidth",
    );
    await c.delay(500);
    await c.evaluate(
      "document.querySelector('[data-command=window-maximize]').click()",
    );
    await c.until('innerWidth===1060');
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
