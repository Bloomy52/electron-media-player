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
module.exports = { libraryEntries, albumEntries };
