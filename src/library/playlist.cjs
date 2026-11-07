class Playlist {
  tracks = [];
  index = -1;
  add(tracks) {
    this.tracks.push(...tracks);
    if (this.index < 0 && this.tracks.length) this.index = 0;
  }
  get current() {
    return this.tracks[this.index] || null;
  }
  select(index) {
    if (Number.isInteger(index) && index >= 0 && index < this.tracks.length)
      this.index = index;
    return this.current;
  }
  move(direction) {
    if (!this.tracks.length) return null;
    this.index =
      (this.index + direction + this.tracks.length) % this.tracks.length;
    return this.current;
  }
  remove(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.tracks.length)
      return null;
    const [removed] = this.tracks.splice(index, 1);
    if (index < this.index) this.index--;
    this.index = Math.min(this.index, this.tracks.length - 1);
    return removed;
  }
}
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}
module.exports = { Playlist, formatTime };
