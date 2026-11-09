const { Playlist } = require('./playlist.cjs');
class PlaybackQueue extends Playlist {
  constructor(random = Math.random) {
    super();
    this.random = random;
    this.shuffle = false;
    this.repeat = 'off';
    this.history = [];
    this.future = [];
  }
  resetOrder() {
    this.history = [];
    this.future = [];
    this.newCycle = false;
  }
  select(index) {
    const old = this.index;
    const track = super.select(index);
    if (old !== this.index) this.resetOrder();
    return track;
  }
  add(tracks) {
    super.add(tracks);
    this.future = [];
  }
  remove(index) {
    const result = super.remove(index);
    this.resetOrder();
    return result;
  }
  reorder(from, to) {
    if (
      ![from, to].every(
        (value) =>
          Number.isInteger(value) && value >= 0 && value < this.tracks.length,
      )
    )
      return false;
    const current = this.index;
    const [track] = this.tracks.splice(from, 1);
    this.tracks.splice(to, 0, track);
    if (current === from) this.index = to;
    else if (from < current && to >= current) this.index = current - 1;
    else if (from > current && to <= current) this.index = current + 1;
    this.resetOrder();
    return true;
  }
  plan(direction = 1, automatic = false) {
    if (!this.tracks.length) return -1;
    if (automatic && this.repeat === 'one') return this.index;
    if (direction < 0 && this.shuffle && this.history.length)
      return this.history.at(-1);
    if (this.shuffle && direction > 0) {
      if (!this.future.length) {
        const seen = new Set([...this.history, this.index]);
        this.future = this.tracks
          .map((_, index) => index)
          .filter((index) => !seen.has(index));
        for (let i = this.future.length - 1; i > 0; i--) {
          const j = Math.floor(this.random() * (i + 1));
          [this.future[i], this.future[j]] = [this.future[j], this.future[i]];
        }
        if (!this.future.length) {
          if (automatic && this.repeat !== 'all') return -1;
          this.newCycle = true;
          this.future = this.tracks
            .map((_, index) => index)
            .filter((index) => index !== this.index);
          for (let i = this.future.length - 1; i > 0; i--) {
            const j = Math.floor(this.random() * (i + 1));
            [this.future[i], this.future[j]] = [this.future[j], this.future[i]];
          }
        }
      }
      return (
        this.future[0] ??
        (this.repeat === 'all' || !automatic ? this.index : -1)
      );
    }
    const next = this.index + direction;
    if (automatic && next >= this.tracks.length && this.repeat !== 'all')
      return -1;
    return (next + this.tracks.length) % this.tracks.length;
  }
  advance(direction = 1, automatic = false) {
    const index = this.plan(direction, automatic);
    if (index < 0) return null;
    if (this.shuffle && index !== this.index) {
      if (direction < 0) {
        this.history.pop();
        this.future.unshift(this.index);
      } else {
        if (this.newCycle) {
          this.history = [];
          this.newCycle = false;
        }
        this.history.push(this.index);
        if (this.future[0] === index) this.future.shift();
      }
    }
    this.index = index;
    return this.current;
  }
  move(direction) {
    return this.advance(direction, false);
  }
}
module.exports = { PlaybackQueue };
