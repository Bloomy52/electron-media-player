const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  readLoopMetadata,
  validateLoop,
} = require('../src/audio/loop-metadata.cjs');
const { wav, aiff, flac, ogg, chunk } = require('./loop-fixtures.cjs');
const parse = (b) => readLoopMetadata(new Blob([b]));
test('WAV smpl normalizes inclusive ends, frame zero, final frame and varying sample rates', async () => {
  for (const rate of [22050, 44100, 48000, 96000]) {
    const { loop } = await parse(wav({ rate, start: 0, end: rate * 4 }));
    assert.deepEqual(loop, {
      enabled: false,
      startFrame: 0,
      endFrameExclusive: rate * 4,
      sampleRate: rate,
      source: 'wav-smpl',
    });
  }
  assert.equal(
    (await parse(wav({ start: 1, end: 2 }))).loop.endFrameExclusive,
    2,
  );
  assert.equal((await parse(wav({ loops: false }))).loop, null);
});
test('WAV rejects unsupported settings, invalid bounds and malformed chunks without changing audio support', async () => {
  for (const options of [
    { type: 1 },
    { fraction: 1 },
    { count: 2 },
    { start: 500, end: 400 },
    { end: 999999 },
    { extra: [chunk('smpl', Buffer.alloc(3))] },
  ])
    assert.equal((await parse(wav(options))).loop, null);
  const bad = wav();
  bad.writeUInt32LE(0xffffffff, 16);
  assert.equal((await parse(bad)).loop, null);
  assert.equal((await parse(Buffer.alloc(3))).loop, null);
});
test('AIFF uses exclusive MARK boundaries and forward sustain only, ignoring release loops', async () => {
  assert.deepEqual((await parse(aiff({ release: 1 }))).loop, {
    enabled: false,
    startFrame: 44100,
    endFrameExclusive: 132300,
    sampleRate: 44100,
    source: 'aiff-inst',
  });
  for (const options of [
    { mode: 0 },
    { mode: 2 },
    { mode: 42 },
    { missing: true },
    { end: 999999 },
  ])
    assert.equal((await parse(aiff(options))).loop, null);
});
test('FLAC, Vorbis and Opus comments validate integer frames, lengths and conflicting tags', async () => {
  for (const make of [
    flac,
    (tags) => ogg(false, tags),
    (tags) => ogg(true, tags),
  ]) {
    const good = await parse(
      make(['loopstart=100', 'LOOPLENGTH=200', 'LOOPEND=300']),
    );
    assert.equal(good.loop.startFrame, 100);
    assert.equal(good.loop.endFrameExclusive, 300);
    for (const tags of [
      [],
      ['LOOPSTART=1'],
      ['LOOPSTART=0', 'LOOPEND=99999999'],
      ['LOOPSTART=-1', 'LOOPEND=3'],
      ['LOOPSTART=1.5', 'LOOPEND=3'],
      ['LOOPSTART=1', 'LOOPEND=3', 'LOOPLENGTH=1'],
      ['LOOPSTART=1', 'LOOPSTART=2', 'LOOPEND=3'],
      ['LOOPSTART=1', 'LOOPLENGTH=9007199254740999'],
    ])
      assert.equal((await parse(make(tags))).loop, null, tags.join(';'));
  }
  assert.equal((await parse(ogg(true))).loop.sampleRate, 48000);
});
test('metadata reading skips large WAV payloads and malformed metadata stays bounded', async () => {
  const b = wav();
  const base = new Blob([b]);
  let bytes = 0;
  const result = await readLoopMetadata({
    size: base.size,
    slice(start, end) {
      bytes += end - start;
      return base.slice(start, end);
    },
  });
  assert.ok(result.loop);
  assert.ok(bytes < 200);
  assert.throws(() => validateLoop(0, 10, 44100, 9, 'test'));
  for (let i = 0; i < b.length; i += 7919)
    assert.equal((await parse(b.subarray(0, i))).loop, null);
});
test('multiple WAV loops select the first supported definition and never hide invalid selected bounds', async () => {
  const template = wav();
  const first = template.subarray(template.length - 60);
  const body = Buffer.concat([first, first.subarray(36)]);
  body.writeUInt32LE(2, 28);
  body.writeUInt32LE(2, 40);
  body.writeUInt32LE(100, 68);
  body.writeUInt32LE(199, 72);
  assert.equal(
    (await parse(wav({ loops: false, extra: [chunk('smpl', body)] }))).loop
      .startFrame,
    100,
  );
  body.writeUInt32LE(0, 40);
  body.writeUInt32LE(999999, 48);
  assert.equal(
    (await parse(wav({ loops: false, extra: [chunk('smpl', body)] }))).loop,
    null,
  );
});
test('AIFF rejects declared frames beyond physical sound data and FLAC rejects truncated comments', async () => {
  const b = aiff();
  b.writeUInt32BE(999999, 22);
  assert.equal((await parse(b)).loop, null);
  const f = flac();
  f.writeUInt32LE(0xffffffff, 46);
  assert.equal((await parse(f)).loop, null);
});
test('Vorbis comments spanning pages are reassembled and broken continuation is rejected', async () => {
  const { page, comments } = require('./loop-fixtures.cjs');
  const head = Buffer.alloc(30);
  head.write('\x01vorbis');
  head.writeUInt32LE(44100, 12);
  const packet = Buffer.concat([
    Buffer.from('\x03vorbis'),
    comments([
      'PADDING=' + 'x'.repeat(1000),
      'LOOPSTART=100',
      'LOOPLENGTH=200',
    ]),
  ]);
  const firstPage = page(packet.subarray(0, 510), { sequence: 1 });
  firstPage[26] = 2;
  const unfinished = Buffer.concat([
    firstPage.subarray(0, 29),
    firstPage.subarray(30),
  ]);
  const second = page(packet.subarray(510), { flags: 1, sequence: 2 });
  const build = () =>
    Buffer.concat([
      page(head, { flags: 2 }),
      unfinished,
      second,
      page(Buffer.from([0]), { flags: 4, sequence: 3, granule: 176400n }),
    ]);
  assert.equal((await parse(build())).loop.endFrameExclusive, 300);
  second[5] = 0;
  assert.equal((await parse(build())).loop, null);
});
