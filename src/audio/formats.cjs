const extensions = [
  'mp3',
  'wav',
  'wma',
  'asf',
  'flac',
  'ogg',
  'oga',
  'aac',
  'm4a',
  'aif',
  'aiff',
  'opus',
  'mid',
  'midi',
];
const supportedCodecs = new Set([
  'mp3',
  'mp3float',
  'aac',
  'alac',
  'flac',
  'vorbis',
  'opus',
  'wmav1',
  'wmav2',
  'pcm_s8',
  'pcm_u8',
  'pcm_s16le',
  'pcm_s16be',
  'pcm_s24le',
  'pcm_s24be',
  'pcm_s32le',
  'pcm_s32be',
  'pcm_f32le',
  'pcm_f32be',
  'pcm_f64le',
  'pcm_f64be',
  'adpcm_ima_wav',
  'adpcm_ms',
  'adpcm_yamaha',
]);
function acceptsFile(name) {
  return extensions.includes(String(name).split('.').pop().toLowerCase());
}
async function hasMidiHeader(file) {
  const header = await file.slice(0, 4).arrayBuffer();
  return (
    header.byteLength === 4 && new DataView(header).getUint32(0) === 0x4d546864
  );
}
function metadataFromProbe(probe, name) {
  const stream = probe.streams?.find((item) => item.codec_type === 'audio');
  if (!stream)
    throw new Error(
      'No readable audio stream. Protected or corrupt media is not supported.',
    );
  if (!supportedCodecs.has(stream.codec_name))
    throw new Error(
      `Unsupported audio codec: ${stream.codec_name || 'unknown'}. WMA Pro/Lossless/Voice, WavPack, Monkey’s Audio and DRM are not supported.`,
    );
  const tags = Object.fromEntries(
    Object.entries({ ...probe.format?.tags, ...stream.tags }).map(
      ([key, value]) => [key.toLowerCase(), value],
    ),
  );
  const duration = Number(stream.duration || probe.format?.duration);
  return {
    title: tags.title || name.replace(/\.[^.]+$/, ''),
    artist: tags.artist || tags.author || '',
    album: tags.album || '',
    genre: tags.genre || '',
    trackNumber: tags.track || '',
    container: probe.format?.format_name || '',
    codec: stream.codec_name,
    duration: Number.isFinite(duration) && duration > 0 ? duration : NaN,
    bitrate: Number(stream.bit_rate || probe.format?.bit_rate) || null,
    sampleRate: Number(stream.sample_rate),
    channels: Number(stream.channels),
    streamIndex: stream.index,
  };
}
function nativeMime(metadata) {
  if (metadata.codec === 'mp3' || metadata.codec === 'mp3float')
    return 'audio/mpeg';
  if (metadata.codec === 'aac')
    return metadata.container.includes('mov')
      ? 'audio/mp4; codecs="mp4a.40.2"'
      : 'audio/aac';
  if (metadata.codec === 'flac') return 'audio/flac';
  if (metadata.codec === 'vorbis') return 'audio/ogg; codecs="vorbis"';
  if (metadata.codec === 'opus') return 'audio/ogg; codecs="opus"';
  if (metadata.container === 'wav' && metadata.codec.startsWith('pcm_'))
    return 'audio/wav';
  return '';
}
module.exports = {
  extensions,
  acceptsFile,
  hasMidiHeader,
  supportedCodecs,
  metadataFromProbe,
  nativeMime,
};
