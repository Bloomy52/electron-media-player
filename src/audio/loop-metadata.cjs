// Container parsing adapted from Audio Lab audioMetadata.ts; playback uses exclusive ends.
// Blob slicing skips audio payloads and bounds metadata memory independently of file size.
const MAX_METADATA = 16 * 1024 * 1024;
function validateLoop(
  startFrame,
  endFrameExclusive,
  sampleRate,
  frames,
  source,
) {
  if (
    ![startFrame, endFrameExclusive, sampleRate, frames].every(
      Number.isSafeInteger,
    ) ||
    sampleRate <= 0 ||
    startFrame < 0 ||
    endFrameExclusive <= startFrame ||
    endFrameExclusive > frames
  )
    throw new Error('Loop markers fall outside the audio frames');
  return { enabled: false, startFrame, endFrameExclusive, sampleRate, source };
}
async function readLoopMetadata(file) {
  const result = { loop: null, warnings: [] };
  let budget = MAX_METADATA;
  const read = async (offset, length) => {
    if (
      length < 0 ||
      offset < 0 ||
      offset + length > file.size ||
      length > budget
    )
      throw new Error('Truncated or oversized loop metadata');
    budget -= length;
    return new Uint8Array(
      await file.slice(offset, offset + length).arrayBuffer(),
    );
  };
  const text = (b, p = 0, n = b.length - p) =>
    new TextDecoder().decode(b.subarray(p, p + n));
  const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  let bounds, rate, frames, source;
  const comments = new Map();
  const readComments = (b, offset) => {
    const v = view(b);
    let p = offset;
    const uint = () => {
      if (p + 4 > b.length) throw new Error('Truncated comments');
      const n = v.getUint32(p, true);
      p += 4;
      return n;
    };
    const vendorLength = uint();
    p += vendorLength;
    const count = uint();
    if (count > 100000) throw new Error('Too many comments');
    for (let i = 0; i < count; i++) {
      const n = uint();
      if (p + n > b.length) throw new Error('Truncated comment');
      const s = text(b, p, n);
      p += n;
      const eq = s.indexOf('=');
      const key = s.slice(0, eq).toUpperCase();
      if (eq > 0 && ['LOOPSTART', 'LOOPEND', 'LOOPLENGTH'].includes(key)) {
        const value = s.slice(eq + 1);
        if (comments.has(key) && comments.get(key) !== value)
          throw new Error(`Conflicting ${key} tags`);
        comments.set(key, value);
      }
    }
  };
  try {
    if (file.size < 12) return result;
    const header = await read(0, 12);
    const magic = text(header, 0, 4);
    if (
      (magic === 'RIFF' && text(header, 8, 4) === 'WAVE') ||
      (magic === 'FORM' && ['AIFF', 'AIFC'].includes(text(header, 8, 4)))
    ) {
      const le = magic === 'RIFF';
      const limit = view(header).getUint32(4, le) + 8;
      if (limit > file.size || limit < 12)
        throw new Error('Invalid container size');
      let alignment = 0,
        dataSize,
        pcm = false,
        sustain,
        definitions = 0,
        soundBytes,
        aiffFrameBytes,
        aiffPCM = false;
      const markers = new Map();
      for (let o = 12; o < limit; ) {
        const h = await read(o, 8);
        const n = view(h).getUint32(4, le);
        const id = text(h, 0, 4);
        const p = o + 8;
        if (p + n > limit) throw new Error(`Truncated ${id} chunk`);
        if (id === 'data' && le) {
          if (dataSize !== undefined)
            throw new Error('Multiple WAV data chunks');
          dataSize = n;
        }
        if (!le && id === 'SSND') {
          if (soundBytes !== undefined || n < 8)
            throw new Error('Invalid SSND chunk');
          const h = await read(p, 8);
          soundBytes = n - 8 - view(h).getUint32(0, false);
          if (soundBytes < 0) throw new Error('Invalid SSND offset');
        }
        if (['fmt ', 'COMM', 'smpl', 'MARK', 'INST'].includes(id)) {
          const b = await read(p, n);
          const v = view(b);
          if (le && id === 'fmt ') {
            rate = v.getUint32(4, true);
            alignment = v.getUint16(12, true);
            const format = v.getUint16(0, true);
            pcm =
              [1, 3].includes(format) ||
              (format === 65534 &&
                n >= 40 &&
                [1, 3].includes(v.getUint32(24, true)) &&
                Array.from(b.subarray(28, 40)).join(',') ===
                  '0,0,16,0,128,0,0,170,0,56,155,113');
          }
          if (!le && id === 'COMM') {
            frames = v.getUint32(2, false);
            aiffFrameBytes =
              v.getUint16(0, false) * Math.ceil(v.getUint16(6, false) / 8);
            aiffPCM =
              text(header, 8, 4) === 'AIFF' ||
              ['NONE', 'sowt', 'fl32', 'fl64', 'FL32', 'FL64'].includes(
                text(b, 18, 4),
              );
            const exp = v.getUint16(8, false);
            rate =
              (exp & 0x8000 ? -1 : 1) *
              (v.getUint32(10, false) * 2 ** 32 + v.getUint32(14, false)) *
              2 ** ((exp & 0x7fff) - 16383 - 63);
          }
          if (le && id === 'smpl') {
            if (++definitions > 1) throw new Error('Multiple smpl chunks');
            const count = v.getUint32(28, true);
            if (36 + count * 24 > n) throw new Error('Truncated sampler loops');
            if (count > 1)
              result.warnings.push('First supported forward WAV loop is used');
            for (let i = 0; i < count; i++) {
              const q = 36 + i * 24;
              if (
                v.getUint32(q + 4, true) ||
                v.getUint32(q + 16, true) ||
                v.getUint32(q + 20, true)
              ) {
                result.warnings.push(
                  'Unsupported WAV loop type, fraction or finite play count ignored',
                );
                continue;
              }
              if (!bounds)
                bounds = [
                  v.getUint32(q + 8, true),
                  v.getUint32(q + 12, true) + 1,
                ];
            }
            source = 'wav-smpl';
          }
          if (!le && id === 'MARK') {
            const count = v.getUint16(0, false);
            let q = 2;
            for (let i = 0; i < count; i++) {
              const id = v.getInt16(q, false);
              const pos = v.getUint32(q + 2, false);
              const len = v.getUint8(q + 6);
              q += 7 + len + ((1 + len) % 2);
              if (q > n || markers.has(id))
                throw new Error('Invalid or duplicate AIFF marker');
              markers.set(id, pos);
            }
          }
          if (!le && id === 'INST') {
            if (++definitions > 1 || n < 20)
              throw new Error('Invalid or multiple INST chunks');
            const mode = v.getUint16(8, false);
            if (mode === 1)
              sustain = [v.getInt16(10, false), v.getInt16(12, false)];
            else if (mode)
              result.warnings.push(
                'Unsupported AIFF sustain loop mode ignored',
              );
            if (v.getUint16(14, false))
              result.warnings.push('AIFF release loop ignored');
          }
        }
        o = p + n + (n % 2);
      }
      if (le && pcm && alignment && dataSize % alignment === 0)
        frames = dataSize / alignment;
      if (
        !le &&
        aiffPCM &&
        (!aiffFrameBytes ||
          soundBytes === undefined ||
          soundBytes < frames * aiffFrameBytes)
      )
        throw new Error('AIFF frame count exceeds sound data');
      if (sustain) {
        bounds = sustain.map((id) => markers.get(id));
        source = 'aiff-inst';
      }
    } else if (magic === 'fLaC') {
      let last = false;
      for (let o = 4; !last; ) {
        const h = await read(o, 4);
        last = !!(h[0] & 128);
        const type = h[0] & 127;
        const n = h[1] * 65536 + h[2] * 256 + h[3];
        if (o + 4 + n > file.size) throw new Error('Truncated FLAC block');
        if (type === 0 || type === 4) {
          const b = await read(o + 4, n);
          if (type === 0) {
            if (n !== 34) throw new Error('Invalid STREAMINFO');
            const packed = view(b).getBigUint64(10, false);
            rate = Number(packed >> 44n);
            frames = Number(packed & ((1n << 36n) - 1n));
          } else readComments(b, 0);
        }
        o += 4 + n;
      }
      source = 'flac-comment';
    } else if (magic === 'OggS') {
      let packet = [],
        packetSize = 0,
        serial,
        codec,
        preSkip = 0,
        gotComments = false,
        sequence;
      for (let o = 0; o < file.size && !gotComments; ) {
        const h = await read(o, 27);
        const v = view(h);
        if (text(h, 0, 4) !== 'OggS' || h[4] !== 0)
          throw new Error('Invalid Ogg page');
        if (!!(h[5] & 1) !== packetSize > 0)
          throw new Error('Invalid Ogg continuation');
        const currentSequence = v.getUint32(18, true);
        if (sequence !== undefined && currentSequence !== sequence + 1)
          throw new Error('Missing Ogg header page');
        sequence = currentSequence;
        serial ??= v.getUint32(14, true);
        if (serial !== v.getUint32(14, true))
          throw new Error('Multiplexed Ogg loops unsupported');
        const lace = await read(o + 27, h[26]);
        const size = lace.reduce((a, b) => a + b, 0);
        const b = await read(o + 27 + lace.length, size);
        let q = 0;
        for (const n of lace) {
          packet.push(b.subarray(q, q + n));
          packetSize += n;
          q += n;
          if (packetSize > MAX_METADATA)
            throw new Error('Oversized Ogg packet');
          if (n < 255) {
            const data = new Uint8Array(packetSize);
            let at = 0;
            for (const part of packet) {
              data.set(part, at);
              at += part.length;
            }
            const sig = text(data, 0, 8);
            if (sig.startsWith('\x01vorbis')) {
              codec = 'vorbis';
              rate = view(data).getUint32(12, true);
            }
            if (sig === 'OpusHead') {
              codec = 'opus';
              rate = 48000;
              preSkip = view(data).getUint16(10, true);
            }
            if (
              (codec === 'vorbis' && sig.startsWith('\x03vorbis')) ||
              (codec === 'opus' && sig === 'OpusTags')
            ) {
              readComments(data, codec === 'opus' ? 8 : 7);
              gotComments = true;
            }
            packet = [];
            packetSize = 0;
          }
        }
        o += 27 + lace.length + size;
      }
      // The final EOS page supplies decoded frame count; reject chained/multiplexed tails.
      const tail = await read(
        Math.max(0, file.size - 65536),
        Math.min(file.size, 65536),
      );
      for (let p = tail.length - 27; p >= 0; p--) {
        if (text(tail, p, 4) !== 'OggS' || !(tail[p + 5] & 4)) continue;
        const v = view(tail);
        const count = tail[p + 26];
        if (p + 27 + count > tail.length) continue;
        let size = 0;
        for (let i = 0; i < count; i++) size += tail[p + 27 + i];
        if (p + 27 + count + size !== tail.length) continue;
        if (v.getUint32(p + 14, true) !== serial)
          throw new Error('Chained Ogg loops unsupported');
        frames = Number(v.getBigUint64(p + 6, true)) - preSkip;
        break;
      }
      source = codec === 'opus' ? 'opus-comment' : 'vorbis-comment';
    }
    if (comments.size) {
      const number = (key) => {
        const s = comments.get(key);
        if (s === undefined) return undefined;
        if (!/^\d+$/.test(s) || !Number.isSafeInteger(Number(s)))
          throw new Error(`Invalid ${key}`);
        return Number(s);
      };
      const start = number('LOOPSTART'),
        end = number('LOOPEND'),
        length = number('LOOPLENGTH');
      if (start === undefined || (end === undefined && length === undefined))
        throw new Error('Incomplete loop tags');
      if (end !== undefined && length !== undefined && end !== start + length)
        throw new Error('Conflicting LOOPEND and LOOPLENGTH');
      bounds = [start, end ?? start + length];
    }
    if (bounds) result.loop = validateLoop(...bounds, rate, frames, source);
  } catch (error) {
    result.loop = null;
    result.warnings.push(`Loop metadata unavailable: ${error.message}`);
  }
  return result;
}
module.exports = { readLoopMetadata, validateLoop };
