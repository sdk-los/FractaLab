const DEFAULT_THROTTLE_MS = 80;
const DEFAULT_DEBOUNCE_MS = 180;

function callback(value, name) {
  if (typeof value !== 'function') throw new TypeError(`${name} must be a function.`);
}

/** Coalesces interactive preview and final render tasks for a viewport update. */
export class RenderQueue {
  #throttleMs;
  #debounceMs;
  #now;
  #setTimer;
  #clearTimer;
  #generation = 0;
  #lastPreviewAt;
  #previewTimer;
  #previewTask;
  #finalTimer;
  #finalTask;
  #disposed = false;

  constructor({
    throttleMs = DEFAULT_THROTTLE_MS,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    now = () => Date.now(),
    setTimer = (callback, delay) => globalThis.setTimeout(callback, delay),
    clearTimer = (timer) => globalThis.clearTimeout(timer),
  } = {}) {
    if (!Number.isFinite(throttleMs) || throttleMs < 0) throw new RangeError('throttleMs must be a finite non-negative number.');
    if (!Number.isFinite(debounceMs) || debounceMs < 0) throw new RangeError('debounceMs must be a finite non-negative number.');
    callback(now, 'now');
    callback(setTimer, 'setTimer');
    callback(clearTimer, 'clearTimer');
    this.#throttleMs = throttleMs;
    this.#debounceMs = debounceMs;
    this.#now = now;
    this.#setTimer = setTimer;
    this.#clearTimer = clearTimer;
  }

  scheduleViewportUpdate({ preview, final }) {
    callback(preview, 'preview');
    callback(final, 'final');
    if (this.#disposed) throw new Error('RenderQueue has been disposed.');

    const generation = ++this.#generation;
    const isCurrent = () => !this.#disposed && this.#generation === generation;
    if (this.#previewTimer !== undefined) {
      this.#clearTimer(this.#previewTimer);
      this.#previewTimer = undefined;
    }
    if (this.#finalTimer !== undefined) {
      this.#clearTimer(this.#finalTimer);
      this.#finalTimer = undefined;
    }
    this.#previewTask?.resolve();
    this.#finalTask?.resolve();

    let resolvePreview;
    let rejectPreview;
    const previewPromise = new Promise((resolve, reject) => {
      resolvePreview = resolve;
      rejectPreview = reject;
    });
    void previewPromise.catch(() => {});
    let resolveFinal;
    let rejectFinal;
    const promise = new Promise((resolve, reject) => {
      resolveFinal = resolve;
      rejectFinal = reject;
    });
    this.#previewTask = {
      generation,
      callback: preview,
      isCurrent,
      promise: previewPromise,
      resolve: resolvePreview,
      reject: rejectPreview,
    };
    this.#finalTask = {
      generation,
      callback: final,
      isCurrent,
      previewPromise,
      resolve: resolveFinal,
      reject: rejectFinal,
    };

    const elapsed = this.#lastPreviewAt === undefined ? Infinity : this.#now() - this.#lastPreviewAt;
    if (elapsed >= this.#throttleMs) this.#runPreview();
    else {
      this.#previewTimer = this.#setTimer(() => {
        this.#previewTimer = undefined;
        this.#runPreview();
      }, this.#throttleMs - elapsed);
    }

    this.#finalTimer = this.#setTimer(() => {
      this.#finalTimer = undefined;
      void this.#runFinal();
    }, this.#debounceMs);
    return promise;
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#generation += 1;
    if (this.#previewTimer !== undefined) this.#clearTimer(this.#previewTimer);
    if (this.#finalTimer !== undefined) this.#clearTimer(this.#finalTimer);
    this.#previewTimer = undefined;
    this.#finalTimer = undefined;
    this.#previewTask?.resolve();
    this.#finalTask?.resolve();
    this.#previewTask = undefined;
    this.#finalTask = undefined;
  }

  #runPreview() {
    const task = this.#previewTask;
    if (!task || task.generation !== this.#generation) return;
    this.#lastPreviewAt = this.#now();
    let result;
    try {
      result = task.callback({ isCurrent: task.isCurrent });
    } catch (error) {
      this.#rejectPreview(task, error);
      return;
    }
    void Promise.resolve(result)
      .then(() => task.resolve())
      .catch((error) => this.#rejectPreview(task, error));
  }

  #rejectPreview(task, error) {
      if (!task.isCurrent()) return;
      this.#clearFinalTimer();
      task.reject(error);
      this.#finalTask?.reject(error);
      this.#finalTask = undefined;
  }

  async #runFinal() {
    const task = this.#finalTask;
    if (!task || task.generation !== this.#generation) return;
    try {
      await task.previewPromise;
      if (!task.isCurrent()) return;
      await task.callback({ isCurrent: task.isCurrent });
      if (task.isCurrent()) task.resolve();
    } catch (error) {
      if (task.isCurrent()) task.reject(error);
    } finally {
      if (this.#finalTask === task) this.#finalTask = undefined;
    }
  }

  #clearFinalTimer() {
    if (this.#finalTimer === undefined) return;
    this.#clearTimer(this.#finalTimer);
    this.#finalTimer = undefined;
  }
}
