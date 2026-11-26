// Development Electron only (packaged fuses disable main inspection).
// macOS dedicated profile: --inspect=9230 --remote-debugging-port=9225.
// Invoke actual native MenuItem handlers through the main-process inspector.
const assert = require('node:assert/strict');
const path = require('node:path');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
const music = require('./test-music.cjs');
async function connectMain() {
  const [target] = await (
    await fetch(
      `http://127.0.0.1:${process.env.WMP_MAIN_TEST_PORT || 9230}/json/list`,
    )
  ).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const job = pending.get(message.id);
      pending.delete(message.id);
      job(message);
    }
  };
  return {
    async evaluate(expression) {
      const response = await new Promise((resolve) => {
        pending.set(++id, resolve);
        socket.send(
          JSON.stringify({
            id,
            method: 'Runtime.evaluate',
            params: { expression, awaitPromise: true, returnByValue: true },
          }),
        );
      });
      if (response.error || response.result.exceptionDetails)
        throw new Error(JSON.stringify(response));
      return response.result.result.value;
    },
    close: () => socket.close(),
  };
}
async function main() {
  const native = await connectMain();
  let c;
  let hook;
  try {
    await native.evaluate(
      `globalThis.__nativeAboutElectron = process.mainModule.require('electron');undefined`,
    );
    const menu = `__nativeAboutElectron.Menu.getApplicationMenu()`;
    const window = `__nativeAboutElectron.BrowserWindow.getAllWindows()[0]`;
    const untilNative = async (expression) => {
      for (let attempt = 0; attempt < 50; attempt++) {
        if (await native.evaluate(expression)) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error(`Timed out: ${expression}`);
    };
    const invoke = `${menu}.getMenuItemById('about-player').click()`;
    const roles = await native.evaluate(
      `${menu}.items[0].submenu.items.map(i=>i.role)`,
    );
    for (const role of ['services', 'hide', 'hideothers', 'unhide', 'quit'])
      assert.ok(roles.includes(role), `${role} retained`);
    assert.equal(
      roles.includes('about'),
      false,
      'default native About panel replaced',
    );
    assert.equal(
      await native.evaluate(`${menu}.getMenuItemById('about-player').label`),
      await native.evaluate(
        `__nativeAboutElectron.Menu.buildFromTemplate([{role:'appMenu'}]).items[0].submenu.items.find(i=>i.role==='about').label`,
      ),
    );
    c = await connectPlayer();
    hook = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: require('./audio-hooks.cjs'),
    });
    await c.send('Page.reload');
    await c.delay(700);
    await c.until('!!document.getElementById("generation")');
    await dropFiles(c, [(await music.loopWav()).file]);
    await c.until('!!__test.engine?.track');
    await c.evaluate('__test.engine.play()');
    await c.until('__test.engine.currentTime>.2');
    const epoch = await c.evaluate('__test.engine.epoch');
    for (const generation of ['7', '8', '9', '10', '11', '12']) {
      await c.evaluate(
        `(()=>{const s=document.getElementById('generation');s.value='${generation}';s.dispatchEvent(new Event('change'))})()`,
      );
      const before = await c.evaluate('__test.engine.currentTime');
      await native.evaluate(`${invoke};${invoke}`);
      await c.until('document.getElementById("about-dialog").open');
      assert.equal(
        await c.evaluate(
          'document.getElementById("about-dialog").dataset.generation',
        ),
        generation,
      );
      assert.equal(
        await c.evaluate('document.querySelectorAll("dialog[open]").length'),
        1,
      );
      await c.delay(200);
      assert.ok((await c.evaluate('__test.engine.currentTime')) > before);
      assert.equal(await c.evaluate('__test.engine.epoch'), epoch);
      await c.evaluate(
        'document.querySelector("#about-dialog button").click()',
      );
      await c.until('!document.getElementById("about-dialog").open');
      console.log(
        `${generation}: macOS About opens shared themed modal; repeated request and playback passed`,
      );
    }
    await native.evaluate(`${window}.minimize();`);
    await c.delay(300);
    await native.evaluate(invoke);
    await c.until('document.getElementById("about-dialog").open');
    await untilNative(`!${window}.isMinimized()`);
    await c.evaluate('document.querySelector("#about-dialog button").click()');
    await native.evaluate(`${window}.hide()`);
    await native.evaluate(invoke);
    await c.until('document.getElementById("about-dialog").open');
    assert.equal(await native.evaluate(`${window}.isVisible()`), true);
    await c.send('Page.removeScriptToEvaluateOnNewDocument', {
      identifier: hook.identifier,
    });
    hook = null;
    c.close();
    c = null;
    await native.evaluate(
      `new Promise(resolve=>{const w=${window};w.once('closed',()=>resolve(true));w.close()})`,
    );
    await native.evaluate(`${invoke};${invoke};${invoke}`);
    await native.evaluate(
      `new Promise(resolve=>{const contents=${window}.webContents;if(contents.isLoadingMainFrame())contents.once('did-finish-load',()=>resolve(true));else resolve(true)})`,
    );
    c = await connectPlayer();
    await c.until('!!document.getElementById("about-dialog")?.open');
    assert.equal(
      await native.evaluate(
        '__nativeAboutElectron.BrowserWindow.getAllWindows().length',
      ),
      1,
    );
    assert.equal(
      await c.evaluate('document.querySelectorAll("dialog[open]").length'),
      1,
    );
    await c.evaluate('document.querySelector("#about-dialog button").click()');
    await native.evaluate(
      `${menu}.items.find(i=>i.label==='Help').submenu.items[0].click()`,
    );
    await c.until('document.getElementById("about-dialog").open');
    assert.deepEqual(c.errors, []);
    console.log(
      'Standard macOS menu roles, minimized/hidden/closed window recovery and Help About passed',
    );
  } finally {
    if (hook && c)
      await c.send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    c?.close();
    native.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
