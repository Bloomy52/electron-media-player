export function setupMediaSession(engine, commands) {
  const session = navigator.mediaSession;
  if (!session) return () => {};
  const handlers = {
    play: commands.play,
    pause: commands.pause || (() => engine.pause()),
    stop: commands.stop || (() => engine.stop()),
    previoustrack: commands.previous,
    nexttrack: commands.next,
    seekbackward: (detail) =>
      engine.seek(engine.currentTime - (detail.seekOffset || 5)),
    seekforward: (detail) =>
      engine.seek(engine.currentTime + (detail.seekOffset || 5)),
    seekto: (detail) => {
      if (Number.isFinite(detail.seekTime)) engine.seek(detail.seekTime);
    },
  };
  const installed = [];
  for (const [action, handler] of Object.entries(handlers)) {
    try {
      session.setActionHandler(action, handler);
      installed.push(action);
    } catch (error) {
      if (error.name !== 'NotSupportedError') throw error;
    }
  }
  let metadataKey;
  const update = () => {
    const track = engine.track;
    session.playbackState = track
      ? engine.paused
        ? 'paused'
        : 'playing'
      : 'none';
    const key = track
      ? JSON.stringify([
          track.id,
          track.title,
          track.name,
          track.artist,
          track.album,
          track.artworkURL,
        ])
      : '';
    if (key !== metadataKey) {
      metadataKey = key;
      if (track && typeof MediaMetadata !== 'undefined')
        session.metadata = new MediaMetadata({
          title: track.title || track.name,
          artist: track.artist || '',
          album: track.album || '',
          artwork: track.artworkURL ? [{ src: track.artworkURL }] : [],
        });
      else session.metadata = null;
    }
    if (session.setPositionState) {
      if (Number.isFinite(engine.duration) && engine.duration > 0)
        session.setPositionState({
          duration: engine.duration,
          playbackRate: 1,
          position: Math.min(engine.duration, Math.max(0, engine.currentTime)),
        });
      else session.setPositionState();
    }
  };
  const events = [
    'play',
    'pause',
    'loadedmetadata',
    'timeupdate',
    'emptied',
    'ended',
    'durationchange',
  ];
  for (const event of events) engine.addEventListener(event, update);
  return () => {
    for (const action of installed) session.setActionHandler(action, null);
    for (const event of events) engine.removeEventListener(event, update);
    session.metadata = null;
    session.playbackState = 'none';
  };
}
