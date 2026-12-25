function libraryEntries(
  tracks,
  query = '',
  group = 'title',
  sort = group,
  descending = false,
) {
  const normalized = query.trim().toLocaleLowerCase();
  const entries = tracks
    .map((track, index) => ({ track, index }))
    .filter(({ track }) =>
      [track.title, track.artist, track.album, track.genre].some((value) =>
        String(value || '')
          .toLocaleLowerCase()
          .includes(normalized),
      ),
    );
  if (!['title', 'artist', 'album', 'genre'].includes(group)) group = 'title';
  if (!['title', 'artist', 'album', 'genre', 'duration', 'name'].includes(sort))
    sort = group;
  return entries.sort((a, b) => {
    const grouped =
      group !== 'title'
        ? String(a.track[group] || '').localeCompare(
            String(b.track[group] || ''),
          )
        : 0;
    const ordered =
      sort === 'duration'
        ? (a.track.duration || 0) - (b.track.duration || 0)
        : String(a.track[sort] || '').localeCompare(
            String(b.track[sort] || ''),
          );
    const trackOrder =
      sort === 'album'
        ? (a.track.trackNumber || 0) - (b.track.trackNumber || 0)
        : 0;
    return (
      (descending ? -1 : 1) * (grouped || ordered || trackOrder) ||
      a.index - b.index
    );
  });
}
// A composite key keeps albums with the same title but different artists distinct.
function albumEntries(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const artist = entry.track.artist || 'Unknown artist';
    const album = entry.track.album || 'Unknown album';
    const key = JSON.stringify([artist, album]);
    if (!groups.has(key))
      groups.set(key, { key, artist, album, artworkURL: null, entries: [] });
    const group = groups.get(key);
    group.entries.push(entry);
    group.artworkURL ||= entry.track.artworkURL || null;
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.album.localeCompare(b.album) || a.artist.localeCompare(b.artist),
  );
}
// Order entries for the album-by-album library: heading, then artist and album.
// Within an album, tracks follow their numbers for the title and album sorts, and
// otherwise keep the order they came in, which libraryEntries has already reversed.
function albumOrder(entries, group, sort = 'title', descending = false) {
  const direction = descending ? -1 : 1;
  const heading = (track) =>
    group === 'genre'
      ? track.genre || 'Unknown genre'
      : track.artist || 'Unknown artist';
  const sections = new Map();
  for (const entry of entries) {
    const name = heading(entry.track);
    if (!sections.has(name)) sections.set(name, []);
    sections.get(name).push(entry);
  }
  return [...sections]
    .sort(([a], [b]) => direction * a.localeCompare(b))
    .flatMap(([name, items]) => {
      const albums = albumEntries(items);
      if (descending) albums.reverse();
      return albums.flatMap((album) => {
        const tracks = ['title', 'album'].includes(sort)
          ? album.entries.toSorted(
              (a, b) =>
                direction *
                ((a.track.trackNumber || 0) - (b.track.trackNumber || 0)),
            )
          : album.entries;
        return tracks.map((entry) => ({
          ...entry,
          heading: name,
          albumKey: album.key,
        }));
      });
    });
}
// The track whose cover stands for each album, by album key. A track on the current
// page comes first, so a cover from another page is only used when it is needed.
function albumCovers(page, all) {
  const covers = new Map();
  for (const { albumKey, track } of [...page, ...all])
    if (track.artworkMime && !covers.has(albumKey)) covers.set(albumKey, track);
  return covers;
}
module.exports = { libraryEntries, albumEntries, albumOrder, albumCovers };
