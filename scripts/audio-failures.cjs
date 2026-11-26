const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { connectPlayer, dropFiles } = require('./cdp.cjs');
const music = require('./test-music.cjs');
async function main() {
  const client = await connectPlayer();
  const { send, evaluate, until, delay } = client;
  let hook;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wmp-audio-errors-'));
  try {
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    hook = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: require('./audio-hooks.cjs'),
    });
    await send('Page.reload');
    await delay(400);
    await until('!!window.__test&&!!document.getElementById("generation")');
    const source = (await music.loopWav()).file;
    await dropFiles(client, [source]);
    await until('document.querySelectorAll("#playlist li").length===1');
    await evaluate(
      `__test.originalPlay=__test.audio[0].play;__test.audio[0].play=async()=>{throw new DOMException('Injected native decoder rejection','NotSupportedError')};document.getElementById('play').click()`,
    );
    await until('__test.source?.mode==="pcm" && __test.position?.frames>12000');
    await evaluate('__test.audio[0].play=__test.originalPlay');
    assert.ok(
      (await evaluate(
        '(()=>{const a=new Uint8Array(__test.analyser.frequencyBinCount);__test.analyser.getByteFrequencyData(a);return Math.max(...a)})()',
      )) > 0,
    );
    console.log(
      'Native decoder rejection recovered through actual WASM playback',
    );
    const bad = path.join(temp, 'bad.wma');
    fs.writeFileSync(bad, 'corrupt ASF');
    await dropFiles(client, [bad]);
    await until(
      'document.getElementById("status").classList.contains("error")',
    );
    assert.equal(
      await evaluate('document.querySelectorAll("#playlist li").length'),
      1,
    );
    const big = path.join(temp, 'oversized.wav');
    fs.writeFileSync(big, '');
    fs.truncateSync(big, 201 * 1024 * 1024);
    await dropFiles(client, [big]);
    await until(
      'document.getElementById("status").textContent.includes("200 MB")',
    );
    assert.equal(
      await evaluate('document.querySelectorAll("#playlist li").length'),
      1,
    );
    // Malformed container metadata must not execute markup or break subsequent loads.
    const broken = path.join(temp, 'broken.m4a');
    fs.writeFileSync(
      broken,
      Buffer.from('00000018667479704d34412000000000', 'hex'),
    );
    await dropFiles(client, [broken]);
    await until(
      'document.getElementById("status").classList.contains("error")',
    );
    const emptyAudio = path.join(temp, 'empty-audio.wav');
    const header = Buffer.alloc(44);
    header.write('RIFF');
    header.writeUInt32LE(36, 4);
    header.write('WAVEfmt ', 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(2, 22);
    header.writeUInt32LE(44100, 24);
    header.writeUInt32LE(176400, 28);
    header.writeUInt16LE(4, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36);
    fs.writeFileSync(emptyAudio, header);
    await evaluate(
      '__test.nativeCanPlay=__test.audio[0].canPlayType;__test.audio[0].canPlayType=()=>""',
    );
    await dropFiles(client, [emptyAudio]);
    await until('document.querySelectorAll("#playlist li").length===2');
    await evaluate(
      'document.querySelectorAll("#playlist .track-select")[1].dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))',
    );
    await until(
      'document.getElementById("status").textContent.includes("No audio samples")',
    );
    const failedEpoch = await evaluate('__test.source.epoch');
    await evaluate('document.getElementById("play").click()');
    await until(
      `__test.source.epoch > ${failedEpoch} && document.getElementById('play').getAttribute('aria-label') === 'Play' && document.getElementById('status').textContent.includes('No audio samples')`,
    );
    await evaluate('__test.audio[0].canPlayType=__test.nativeCanPlay');
    await evaluate('document.getElementById("clear").click()');
    await dropFiles(client, [source]);
    await until('document.querySelectorAll("#playlist li").length===1');
    await evaluate('document.getElementById("play").click()');
    await until('!__test.audio[0].paused');
    assert.equal(await evaluate('__test.source.mode'), 'native');
    await evaluate('document.getElementById("clear").click()');
    assert.deepEqual(client.errors, []);
    console.log(
      'PASS corrupt/oversized/broken metadata errors, native fallback, and recovery to native playback',
    );
  } finally {
    if (hook)
      await send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.identifier,
      });
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await send('Page.reload');
    client.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
