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
    await c.send('Page.bringToFront');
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
    // Version 12's Now Playing has its own remembered size.
    await select('12');
    await view('now');
    await sized(400, 420);
    await view('library');
    await sized(1060, 740);
    await view('now');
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
