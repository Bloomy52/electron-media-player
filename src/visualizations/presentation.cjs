// WMP timer arithmetic from upstream app/src/app/ticker.ts at cc79d5f (MIT).
// The rendering engines remain unchanged. This host scheduler never catches up skipped frames.
function wmpDelay(history, milliseconds) {
  const had = history.length;
  history.push(milliseconds);
  if (history.length > 8) history.shift();
  if (had < 8) return 30;
  const average = history.reduce((a, b) => a + b, 0) / 8;
  return Math.trunc(
    Math.min(500, Math.max(10, Math.max(average / 0.6, 100 / 3) - average)),
  );
}
function presentationRect(width, height, viewWidth, viewHeight, mode) {
  const ratio =
    mode === 'native'
      ? 1
      : mode === 'aspect'
        ? Math.min(viewWidth / width, viewHeight / height)
        : null;
  const w = ratio === null ? viewWidth : Math.max(1, Math.round(width * ratio));
  const h =
    ratio === null ? viewHeight : Math.max(1, Math.round(height * ratio));
  return {
    width: w,
    height: h,
    left: Math.round((viewWidth - w) / 2),
    top: Math.round((viewHeight - h) / 2),
  };
}
// wmpvis.dll scales Musical Colors' 350x320 canvas at most 3x per axis and pads a larger window
// black from the top-left (kept unchanged upstream). Outside native layout, render within that
// limit and let the canvas stretch the picture over the whole view.
function renderSize(kind, width, height, mode) {
  if (kind !== 'musical' || mode === 'native') return [width, height];
  const k = Math.min(1, 1050 / width, 960 / height);
  return [
    Math.max(16, Math.round(width * k)),
    Math.max(16, Math.round(height * k)),
  ];
}
// The Bars preset draws 50 bars of 5 pixels (300 pixels with gaps) however wide the view is.
// Render at a whole fraction of a large view, so enlarged bars fill it and keep sharp edges.
// Upstream shrinks the surface again by the rendering scale, so leave room for that.
const barsWidth = 330;
function barsSize(width, height, mode, scale = 1) {
  const step =
    mode === 'native'
      ? 1
      : Math.max(1, Math.floor((width * scale) / barsWidth));
  return [
    Math.max(16, Math.round(width / step)),
    Math.max(16, Math.round(height / step)),
  ];
}
function nextSelection(definitions, mode, preset, direction, family = false) {
  const index = Math.max(
    0,
    definitions.findIndex((d) => d.id === mode),
  );
  const current = definitions[index];
  if (!current) return null;
  const step = direction < 0 ? -1 : 1;
  if (family)
    return {
      mode: definitions[
        (index + step + definitions.length) % definitions.length
      ].id,
    };
  const p = current.presets.findIndex((item) => item.id === preset);
  return {
    mode: current.id,
    preset:
      current.presets[
        (Math.max(0, p) + step + current.presets.length) %
          current.presets.length
      ].id,
  };
}
module.exports = {
  wmpDelay,
  presentationRect,
  renderSize,
  barsSize,
  nextSelection,
};
