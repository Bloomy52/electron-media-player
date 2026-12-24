// Loads the Node build of the supplied core for test-only scripts. It shares
// ffmpeg-core.wasm with the browser build, which cannot start its threads in Node.
export async function loadCore() {
  const { default: create } =
    await import('../vendor/ffmpeg/ffmpeg-core.node.mjs');
  return create();
}
