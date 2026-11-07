function readMetadata(name, bytes) {
  const result = {
    title: name.replace(/\.(mp3|wav)$/i, ''),
    artist: '',
    album: '',
  };
  if (!/\.mp3$/i.test(name)) return result;
  const ascii = (data) => String.fromCharCode(...data);
  const syncsafe = (data) =>
    data.reduce((value, byte) => value * 128 + (byte & 127), 0);
  const decode = (data) => {
    const encoding = data[0];
    let content = data.subarray(1);
    let charset = 'windows-1252';
    if (encoding === 3) charset = 'utf-8';
    else if (encoding === 2) charset = 'utf-16be';
    else if (encoding === 1) {
      charset =
        content[0] === 254 && content[1] === 255 ? 'utf-16be' : 'utf-16le';
      if (
        (content[0] === 255 && content[1] === 254) ||
        (content[0] === 254 && content[1] === 255)
      )
        content = content.subarray(2);
    }
    return new TextDecoder(charset).decode(content).replace(/\0.*$/, '').trim();
  };
  if (bytes.length >= 128) {
    const tag = bytes.subarray(bytes.length - 128);
    if (ascii(tag.subarray(0, 3)) === 'TAG') {
      const text = (start, end) =>
        decode(new Uint8Array([0, ...tag.subarray(start, end)]));
      result.title = text(3, 33) || result.title;
      result.artist = text(33, 63);
      result.album = text(63, 93);
    }
  }
  // Compressed, unsynchronized and extended-header tags deliberately use the fallback.
  if (
    bytes.length < 10 ||
    ascii(bytes.subarray(0, 3)) !== 'ID3' ||
    ![3, 4].includes(bytes[3]) ||
    bytes[5] !== 0
  )
    return result;
  const limit = Math.min(bytes.length, 10 + syncsafe(bytes.subarray(6, 10)));
  const fields = { TIT2: 'title', TPE1: 'artist', TALB: 'album' };
  for (let offset = 10; offset + 10 <= limit; ) {
    const id = ascii(bytes.subarray(offset, offset + 4));
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const sizeBytes = bytes.subarray(offset + 4, offset + 8);
    const size =
      bytes[3] === 4
        ? syncsafe(sizeBytes)
        : sizeBytes.reduce((value, byte) => value * 256 + byte, 0);
    if (size < 1 || offset + 10 + size > limit) break;
    if (fields[id] && bytes[offset + 8] === 0 && bytes[offset + 9] === 0) {
      const value = decode(bytes.subarray(offset + 10, offset + 10 + size));
      if (value) result[fields[id]] = value;
    }
    offset += 10 + size;
  }
  return result;
}
module.exports = { readMetadata };
