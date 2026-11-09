const frequencies = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
function equalizerValues(values) {
  return frequencies.map((_, index) =>
    Number.isFinite(values?.[index])
      ? Math.max(-12, Math.min(12, values[index]))
      : 0,
  );
}
function connectEqualizer(context, input, output, values) {
  const filters = frequencies.map((frequency) => {
    const filter = context.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = frequency;
    filter.Q.value = 1;
    return filter;
  });
  const headroom = context.createGain();
  input.connect(headroom);
  let previous = headroom;
  for (const filter of filters) {
    previous.connect(filter);
    previous = filter;
  }
  previous.connect(output);
  const configure = (source) => {
    const gains = equalizerValues(source);
    // Automatic headroom reduces clipping when boosting a band. Flat is unity gain.
    headroom.gain.setTargetAtTime(
      10 ** (-Math.max(0, ...gains) / 20),
      context.currentTime,
      0.015,
    );
    filters.forEach((filter, index) =>
      filter.gain.setTargetAtTime(gains[index], context.currentTime, 0.015),
    );
  };
  configure(values);
  return {
    configure,
    destroy() {
      headroom.disconnect();
      for (const filter of filters) filter.disconnect();
    },
  };
}
module.exports = { frequencies, equalizerValues, connectEqualizer };
