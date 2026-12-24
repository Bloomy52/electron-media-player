const assert = require('node:assert/strict');
async function connectPlayer() {
  const targets = await (
    await fetch(`http://127.0.0.1:${process.env.WMP_TEST_PORT || 9223}/json`)
  ).json();
  const target = targets.find(
    (item) => item.type === 'page' && item.title === 'Electron Media Player',
  );
  assert.ok(
    target,
    'Launch a dedicated player with --remote-debugging-port=9223',
  );
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const job = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) job.reject(new Error(JSON.stringify(message.error)));
      else job.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown')
      errors.push(
        message.params.exceptionDetails.exception?.description ||
          message.params.exceptionDetails.text,
      );
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (result.exceptionDetails)
      throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (expression, seconds = 20) => {
    for (let i = 0; i < seconds * 10; i++) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(
      `Timed out: ${expression}\n${await evaluate('document.getElementById("status").textContent')}`,
    );
  };
  await send('Log.enable');
  await send('Runtime.enable');
  await send('Page.enable');
  return { send, evaluate, delay, until, errors, close: () => socket.close() };
}
// The main process of a development Electron started with --inspect=9230.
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
async function dropFiles(client, files) {
  await client.evaluate(
    `(() => { document.getElementById('test-input')?.remove();const input=document.createElement('input');input.type='file';input.multiple=true;input.id='test-input';input.hidden=true;input.onchange=()=>{const dt=new DataTransfer();for(const file of input.files)dt.items.add(file);document.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));};document.body.append(input);})()`,
  );
  const doc = await client.send('DOM.getDocument');
  const node = await client.send('DOM.querySelector', {
    nodeId: doc.root.nodeId,
    selector: '#test-input',
  });
  await client.send('DOM.setFileInputFiles', { nodeId: node.nodeId, files });
}
module.exports = { connectMain, connectPlayer, dropFiles };
module.exports.processSnapshot = async function processSnapshot() {
  const info = await (
    await fetch(
      `http://127.0.0.1:${process.env.WMP_TEST_PORT || 9223}/json/version`,
    )
  ).json();
  const socket = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  return new Promise((resolve, reject) => {
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id !== 1) return;
      socket.close();
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result.processInfo);
    };
    socket.send(JSON.stringify({ id: 1, method: 'SystemInfo.getProcessInfo' }));
  });
};
