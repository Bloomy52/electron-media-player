const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PlaybackQueue } = require('../src/library/queue.cjs');
const {
  equalizerValues,
  connectEqualizer,
} = require('../src/audio/equalizer.cjs');
test('queue repeat and shuffle visit every item once, plan is stable and history goes back', () => {
  const queue = new PlaybackQueue(() => 0.25);
  queue.add([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]);
  queue.shuffle = true;
  const seen = [queue.current.id];
  for (let i = 0; i < 3; i++) {
    const planned = queue.plan(1, true);
    assert.equal(queue.plan(1, true), planned);
    seen.push(queue.advance(1, true).id);
  }
  assert.equal(new Set(seen).size, 4);
  assert.equal(queue.advance(1, true), null);
  const last = queue.index;
  queue.move(-1);
  assert.notEqual(queue.index, last);
  queue.move(1);
  assert.equal(queue.index, last);
  queue.repeat = 'all';
  assert.ok(queue.advance(1, true));
  for (let i = 0; i < 12; i++) assert.ok(queue.advance(1, true));
  queue.repeat = 'one';
  const current = queue.current;
  assert.equal(queue.advance(1, true), current);
  queue.shuffle = false;
  queue.repeat = 'off';
  queue.select(3);
  assert.equal(queue.advance(1, true), null);
  assert.equal(queue.move(1).id, 'a');
});
test('queue editing preserves the active occurrence including duplicate entries', () => {
  const shared = { id: 'same' };
  const queue = new PlaybackQueue();
  queue.add([shared, { id: 'other' }, shared]);
  queue.select(2);
  queue.reorder(0, 1);
  assert.equal(queue.index, 2);
  queue.reorder(2, 0);
  assert.equal(queue.index, 0);
  assert.equal(queue.current, shared);
  queue.remove(2);
  assert.equal(queue.current, shared);
  assert.equal(queue.reorder(10, 0), false);
});
test('equalizer clamps bands and applies real filter gains with automatic headroom', () => {
  assert.deepEqual(
    equalizerValues([Infinity, 99, -99]),
    [0, 12, -12, 0, 0, 0, 0, 0, 0, 0],
  );
  const nodes = [];
  const param = () => ({
    value: 0,
    setTargetAtTime(value) {
      this.value = value;
    },
  });
  const make = () => ({
    connect() {},
    disconnect() {
      this.disconnected = true;
    },
    gain: param(),
    frequency: param(),
    Q: param(),
  });
  const context = {
    currentTime: 0,
    createBiquadFilter() {
      const node = make();
      nodes.push(node);
      return node;
    },
    createGain() {
      const node = make();
      nodes.push(node);
      return node;
    },
  };
  const equalizer = connectEqualizer(context, make(), make(), [6]);
  assert.equal(nodes[0].gain.value, 6);
  assert.ok(Math.abs(nodes[10].gain.value - 0.501187) < 0.00001);
  equalizer.configure([]);
  assert.equal(nodes[10].gain.value, 1);
  assert.ok(nodes.slice(0, 10).every((node) => node.gain.value === 0));
  equalizer.destroy();
  assert.ok(nodes.every((node) => node.disconnected));
});
