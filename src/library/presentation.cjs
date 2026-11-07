function libraryEntries(tracks, query = '', group = 'title') {
  const normalized = query.trim().toLocaleLowerCase();
  const entries = tracks
    .map((track, index) => ({ track, index }))
    .filter(({ track }) =>
      [track.title, track.artist, track.album].some((value) =>
        String(value || '')
          .toLocaleLowerCase()
          .includes(normalized),
      ),
    );
  if (!['title', 'artist', 'album'].includes(group)) group = 'title';
  return entries.sort(
    (a, b) =>
      String(a.track[group] || '').localeCompare(
        String(b.track[group] || ''),
      ) || a.index - b.index,
  );
}
module.exports = { libraryEntries };
