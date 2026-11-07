const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Playlist, formatTime } = require('../src/library/playlist.cjs');
const { readMetadata } = require('../src/audio/metadata.cjs');
test('playlist selection, wraparound and removal preserve the active track', () => {
  const list = new Playlist();
  assert.equal(list.move(1), null);
  const a = { title: 'a' };
  const b = { title: 'b' };
  const c = { title: 'c' };
  list.add([a, b, c]);
  assert.equal(list.current, a);
  assert.equal(list.move(-1), c);
  assert.equal(list.move(1), a);
  list.select(2);
  list.remove(0);
  assert.equal(list.current, c);
  list.remove(1);
  assert.equal(list.current, b);
  assert.equal(list.remove(-1), null);
  assert.equal(list.select(99), b);
  list.remove(0);
  assert.equal(list.current, null);
  assert.equal(list.index, -1);
});
test('duration formatting handles unknown, invalid and long tracks', () => {
  assert.equal(formatTime(NaN), '0:00');
  assert.equal(formatTime(Infinity), '0:00');
  assert.equal(formatTime(-2), '0:00');
  assert.equal(formatTime(65.9), '1:05');
  assert.equal(formatTime(3601), '60:01');
});
test('metadata reads ID3v1 safely and falls back to filenames', () => {
  assert.equal(readMetadata('Song.wav', new Uint8Array()).title, 'Song');
  const bytes = new Uint8Array(128);
  bytes.set(Buffer.from('TAG'));
  bytes.set(Buffer.from('Title'), 3);
  bytes.set(Buffer.from('Artist'), 33);
  assert.deepEqual(readMetadata('test.mp3', bytes), {
    title: 'Title',
    artist: 'Artist',
    album: '',
  });
  assert.equal(readMetadata('<b>.mp3', new Uint8Array(129)).title, '<b>');
});
test('ID3v2 UTF-8 text and malformed frame boundaries', () => {
  const text = Buffer.from([3, ...Buffer.from('Example title')]);
  const frame = Buffer.alloc(10);
  frame.write('TIT2');
  frame.writeUInt32BE(text.length, 4);
  const header = Buffer.from([
    73,
    68,
    51,
    3,
    0,
    0,
    0,
    0,
    0,
    frame.length + text.length,
  ]);
  const tag = Buffer.concat([header, frame, text]);
  assert.equal(readMetadata('fallback.mp3', tag).title, 'Example title');
  assert.equal(
    readMetadata('fallback.mp3', tag.subarray(0, 20)).title,
    'fallback',
  );
});
