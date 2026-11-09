export class DecoderClient {
  constructor() {
    this.queue = [];
    this.sequence = 0;
    this.metrics = {};
  }
  request(op, payload = {}, priority = false) {
    if (this.destroyed)
      return Promise.reject(new Error('Decoder has been closed'));
    if (op === 'stream') this.cancel();
    return new Promise((resolve, reject) => {
      this.queue[priority ? 'unshift' : 'push']({
        id: ++this.sequence,
        op,
        payload,
        resolve,
        reject,
      });
      this.pump();
    });
  }
  pump() {
    if (this.current || !this.queue.length || this.destroyed) return;
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = ({ data }) => {
        if (data.id !== this.current?.id) return;
        const job = this.current;
        clearTimeout(this.timer);
        this.current = null;
        if (data.metrics) {
          this.metrics = data.metrics;
          // The supplied CLI wrapper allocates argv strings; recycle only between commands.
          if (
            data.metrics.calls >= 128 ||
            data.metrics.heap > 128 * 1024 * 1024
          ) {
            this.worker.terminate();
            this.worker = null;
          }
        }
        if (data.error) job.reject(new Error(data.error));
        else job.resolve(data.result);
        this.pump();
      };
      this.worker.onerror = (event) => {
        event.preventDefault();
        this.fail(new Error(event.message || 'Decoder worker failed'));
      };
    }
    this.current = this.queue.shift();
    const { id, op, payload } = this.current;
    if (op !== 'stream')
      this.timer = setTimeout(
        () => this.fail(new Error('Metadata decoder timed out')),
        15000,
      );
    this.worker.postMessage({ id, op, ...payload });
  }
  cancel() {
    if (this.current?.payload.buffer) {
      const control = new Int32Array(this.current.payload.buffer, 0, 8);
      Atomics.store(control, 4, 1);
      Atomics.notify(control, 2);
    }
    for (const job of this.queue.splice(0))
      job.reject(new DOMException('Superseded', 'AbortError'));
  }
  fail(error) {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.current?.reject(error);
    this.current = null;
    for (const job of this.queue.splice(0)) job.reject(error);
  }
  destroy() {
    this.destroyed = true;
    this.cancel();
    this.fail(new DOMException('Closed', 'AbortError'));
  }
}
