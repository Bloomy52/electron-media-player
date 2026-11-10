// Small generated container fixtures; no copyrighted audio is committed.
const chunk = (id, body, le = true) => {
  const h = Buffer.alloc(8);
  h.write(id);
  h[le ? 'writeUInt32LE' : 'writeUInt32BE'](body.length, 4);
  return Buffer.concat([h, body, Buffer.alloc(body.length % 2)]);
};
const container = (id, type, chunks, le = true) => {
  const body = Buffer.concat([Buffer.from(type), ...chunks]);
  const h = Buffer.alloc(8);
  h.write(id);
  h[le ? 'writeUInt32LE' : 'writeUInt32BE'](body.length, 4);
  return Buffer.concat([h, body]);
};
function wav({
  rate = 44100,
  frames = rate * 4,
  start = rate,
  end = rate * 3,
  loops = true,
  type = 0,
  fraction = 0,
  count = 0,
  extra = [],
} = {}) {
  const fmt = Buffer.alloc(16);
  fmt.writeUInt16LE(1);
  fmt.writeUInt16LE(1, 2);
  fmt.writeUInt32LE(rate, 4);
  fmt.writeUInt32LE(rate * 2, 8);
  fmt.writeUInt16LE(2, 12);
  fmt.writeUInt16LE(16, 14);
  const pcm = Buffer.alloc(frames * 2);
  for (let i = 0; i < frames; i++)
    pcm.writeInt16LE(
      Math.round(Math.sin((i / rate) * Math.PI * 440 * 2) * 8192),
      i * 2,
    );
  const smpl = Buffer.alloc(60);
  smpl.writeUInt32LE(1, 28);
  smpl.writeUInt32LE(type, 40);
  smpl.writeUInt32LE(start, 44);
  smpl.writeUInt32LE(end - 1, 48);
  smpl.writeUInt32LE(fraction, 52);
  smpl.writeUInt32LE(count, 56);
  return container('RIFF', 'WAVE', [
    chunk('fmt ', fmt),
    chunk('data', pcm),
    ...(loops ? [chunk('smpl', smpl)] : []),
    ...extra,
  ]);
}
function aiff({
  mode = 1,
  start = 44100,
  end = 132300,
  release = 0,
  missing = false,
} = {}) {
  const comm = Buffer.alloc(18);
  comm.writeUInt16BE(1);
  comm.writeUInt32BE(176400, 2);
  comm.writeUInt16BE(16, 6);
  comm.set(Buffer.from('400eac44000000000000', 'hex'), 8);
  const mark = Buffer.alloc(18);
  mark.writeUInt16BE(2);
  mark.writeInt16BE(1, 2);
  mark.writeUInt32BE(start, 4);
  mark.writeInt16BE(2, 10);
  mark.writeUInt32BE(end, 12);
  const inst = Buffer.alloc(20);
  inst.writeUInt16BE(mode, 8);
  inst.writeInt16BE(1, 10);
  inst.writeInt16BE(missing ? 3 : 2, 12);
  inst.writeUInt16BE(release, 14);
  const sound = Buffer.alloc(8 + 176400 * 2);
  return container(
    'FORM',
    'AIFF',
    [
      chunk('COMM', comm, false),
      chunk('MARK', mark, false),
      chunk('INST', inst, false),
      chunk('SSND', sound, false),
    ],
    false,
  );
}
function comments(tags = ['LOOPSTART=44100', 'LOOPEND=132300']) {
  const uint = (n) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n);
    return b;
  };
  return Buffer.concat([
    uint(0),
    uint(tags.length),
    ...tags.flatMap((s) => [uint(Buffer.byteLength(s)), Buffer.from(s)]),
  ]);
}
function flac(tags) {
  const info = Buffer.alloc(34);
  info.writeBigUInt64BE((44100n << 44n) | 176400n, 10);
  const c = comments(tags);
  const h = Buffer.alloc(4);
  h[0] = 132;
  h.writeUIntBE(c.length, 1, 3);
  return Buffer.concat([
    Buffer.from('fLaC'),
    Buffer.from([0, 0, 0, 34]),
    info,
    h,
    c,
  ]);
}
function page(
  data,
  { flags = 0, granule = 0n, serial = 7, sequence = 0 } = {},
) {
  const lace = [];
  for (let n = data.length; n >= 255; n -= 255) lace.push(255);
  lace.push(data.length % 255);
  const h = Buffer.alloc(27);
  h.write('OggS');
  h[5] = flags;
  h.writeBigUInt64LE(granule, 6);
  h.writeUInt32LE(serial, 14);
  h.writeUInt32LE(sequence, 18);
  h[26] = lace.length;
  return Buffer.concat([h, Buffer.from(lace), data]);
}
function ogg(opus = false, tags) {
  const h = Buffer.alloc(opus ? 19 : 30);
  h.write(opus ? 'OpusHead' : '\x01vorbis');
  if (opus) {
    h[8] = 1;
    h[9] = 1;
    h.writeUInt16LE(312, 10);
    h.writeUInt32LE(44100, 12);
  } else {
    h[11] = 1;
    h.writeUInt32LE(44100, 12);
  }
  return Buffer.concat([
    page(h, { flags: 2 }),
    page(
      Buffer.concat([
        Buffer.from(opus ? 'OpusTags' : '\x03vorbis'),
        comments(tags),
      ]),
      { sequence: 1 },
    ),
    page(Buffer.from([0]), {
      flags: 4,
      granule: opus ? 192312n : 176400n,
      sequence: 2,
    }),
  ]);
}
module.exports = { chunk, container, wav, aiff, comments, flac, ogg, page };
