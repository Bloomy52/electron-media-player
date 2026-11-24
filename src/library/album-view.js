import { albumEntries } from './presentation.cjs';
import { icon } from '../interfaces/icons.cjs';

export function albumCover(url, label) {
  const cover = document.createElement('span');
  cover.className = 'album-cover';
  if (url) {
    const image = document.createElement('img');
    image.src = url;
    image.alt = label;
    cover.append(image);
  } else {
    cover.innerHTML = icon('music');
    cover.setAttribute('aria-label', 'No album artwork');
  }
  return cover;
}
export function renderAlbums(
  container,
  entries,
  selectedKey,
  { open, play, row, page = 0, pageSize = Infinity },
) {
  const groups = albumEntries(entries);
  const selected = groups.find((group) => group.key === selectedKey);
  container.classList.toggle('album-grid', !selected);
  if (selected) {
    const header = document.createElement('div');
    header.className = 'album-detail-header';
    const description = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = selected.album;
    const artist = document.createElement('p');
    artist.textContent = `${selected.artist} · ${selected.entries.length} ${selected.entries.length === 1 ? 'track' : 'tracks'}`;
    const back = document.createElement('button');
    back.textContent = 'All albums';
    back.onclick = () => open(null);
    const start = document.createElement('button');
    start.textContent = 'Play first track';
    start.onclick = () => play(selected.entries[0].index);
    description.append(title, artist, back, start);
    header.append(albumCover(selected.artworkURL, selected.album), description);
    container.replaceChildren(
      header,
      ...(Number.isFinite(pageSize)
        ? selected.entries.slice(page * pageSize, (page + 1) * pageSize)
        : selected.entries
      ).map(({ track, index }) => row(track, index, true)),
    );
    return selected;
  }
  const visible = Number.isFinite(pageSize)
    ? groups.slice(page * pageSize, (page + 1) * pageSize)
    : groups;
  const tiles = visible.map((group) => {
    const tile = document.createElement('button');
    tile.className = 'album-tile';
    tile.dataset.albumKey = group.key;
    const title = document.createElement('strong');
    title.textContent = group.album;
    const artist = document.createElement('span');
    artist.textContent = group.artist;
    const count = document.createElement('span');
    count.textContent = `${group.entries.length} ${group.entries.length === 1 ? 'track' : 'tracks'}`;
    tile.append(
      albumCover(group.artworkURL, group.album),
      title,
      artist,
      count,
    );
    tile.setAttribute(
      'aria-label',
      `Open album ${group.album} by ${group.artist}`,
    );
    tile.onclick = () => open(group.key);
    return tile;
  });
  if (!tiles.length) {
    const empty = document.createElement('p');
    empty.className = 'library-empty';
    empty.textContent = entries.length
      ? 'No albums.'
      : 'No matching music. Add files or clear the search.';
    tiles.push(empty);
  }
  container.replaceChildren(...tiles);
  return null;
}
