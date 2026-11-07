// Interpolate a small neighborhood so narrow FFT peaks form flowing curves.
function spectrumAt(bands, position) {
  const x = Math.max(0, Math.min(1, position)) * (bands.length - 1);
  const center = Math.floor(x);
  const fraction = x - center;
  const at = (index) => bands[Math.max(0, Math.min(bands.length - 1, index))];
  const smooth = (index) =>
    (at(index - 2) +
      2 * at(index - 1) +
      3 * at(index) +
      2 * at(index + 1) +
      at(index + 2)) /
    9;
  return smooth(center) * (1 - fraction) + smooth(center + 1) * fraction;
}
module.exports = { spectrumAt };
