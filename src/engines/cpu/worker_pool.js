import { createWorkerMessage, isWorkerMessage } from './worker_protocol.js';

/** Small task pool for module workers. Each worker runs one task at a time. */
export class CpuWorkerPool {
  #workerFactory;
  #slots = [];
  #queue = [];
  #nextTaskId = 1;
  #disposed = false;

  constructor({ size = defaultPoolSize(), workerFactory = createCpuWorker } = {}) {
    if (!Number.isSafeInteger(size) || size < 1 || size > 32) throw new RangeError('Worker pool size must be an integer from 1 to 32.');
    if (typeof workerFactory !== 'function') throw new TypeError('workerFactory must be a function.');
    this.size = size;
    this.#workerFactory = workerFactory;
  }

  async initialize() {
    if (this.#disposed) throw new Error('Cannot initialize a disposed CPU worker pool.');
    if (this.#slots.length) return this;
    try {
      this.#slots = Array.from({ length: this.size }, (_, index) => this.#createSlot(index));
      await Promise.all(this.#slots.map((slot) => slot.ready));
      return this;
    } catch (error) {
      await this.dispose();
      throw error;
    }
  }

  run(payload) {
    if (this.#disposed) return Promise.reject(new Error('CPU worker pool is disposed.'));
    if (!this.#slots.length) return Promise.reject(new Error('CPU worker pool is not initialized.'));
    return new Promise((resolve, reject) => {
      this.#queue.push({ taskId: `cpu-${this.#nextTaskId++}`, payload, resolve, reject });
      this.#drain();
    });
  }

  recycle(result) {
    if (!result?._worker || this.#disposed) return false;
    const buffers = [
      result.iteration && { kind: 'iteration', buffer: result.iteration.buffer },
      result.smoothIteration && { kind: 'smoothIteration', buffer: result.smoothIteration.buffer },
      result.status && { kind: 'status', buffer: result.status.buffer },
      result.rootIndex && { kind: 'rootIndex', buffer: result.rootIndex.buffer },
    ].filter(Boolean);
    const transfer = buffers.map((entry) => entry.buffer);
    try {
      result._worker.postMessage(createWorkerMessage('recycle-buffers', `recycle-${this.#nextTaskId++}`, { buffers }), transfer);
      return true;
    } catch {
      return false;
    }
  }

  cancelRender(renderId) {
    let cancelled = 0;
    const keep = [];
    for (const task of this.#queue) {
      if (task.payload?.request?.renderId === renderId) {
        task.resolve({ type: 'cancelled', renderId });
        cancelled += 1;
      } else keep.push(task);
    }
    this.#queue = keep;
    return cancelled;
  }

  async dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    const error = new Error('CPU worker pool was disposed.');
    for (const task of this.#queue.splice(0)) task.reject(error);
    for (const slot of this.#slots) {
      if (slot.task) slot.task.reject(error);
      slot.worker.removeEventListener?.('message', slot.onMessage);
      slot.worker.removeEventListener?.('error', slot.onError);
      slot.worker.terminate();
    }
    this.#slots = [];
  }

  #createSlot(index) {
    const worker = this.#workerFactory(index);
    const slot = { worker, task: null, ready: Promise.resolve() };
    slot.onMessage = (event) => {
      const message = event.data;
      if (!isWorkerMessage(message)) return;
      if (message.type === 'ready') return;
      if (!slot.task || message.taskId !== slot.task.taskId) return;
      const task = slot.task;
      slot.task = null;
      if (message.type === 'result') task.resolve({ ...message, _worker: slot.worker });
      else if (message.type === 'error') {
        const error = new Error(message.error?.message ?? 'CPU worker task failed.');
        error.name = message.error?.name ?? 'Error';
        if (message.error?.code) error.code = message.error.code;
        task.reject(error);
      }
      this.#drain();
    };
    slot.onError = (event) => {
      const error = event.error ?? new Error(event.message ?? 'CPU worker failed.');
      slot.task?.reject(error);
      slot.task = null;
      const queued = this.#queue.splice(0);
      for (const task of queued) task.reject(error);
      worker.terminate();
      this.#slots = this.#slots.filter((candidate) => candidate !== slot);
      if (!this.#disposed && this.#slots.length === 0) this.#disposed = true;
    };
    worker.addEventListener('message', slot.onMessage);
    worker.addEventListener('error', slot.onError);
    return slot;
  }

  #drain() {
    if (this.#disposed) return;
    for (const slot of this.#slots) {
      if (slot.task || this.#queue.length === 0) continue;
      const task = this.#queue.shift();
      slot.task = task;
      try {
        slot.worker.postMessage(createWorkerMessage('render-chunk', task.taskId, task.payload));
      } catch (error) {
        slot.task = null;
        task.reject(error);
      }
    }
  }
}

export function defaultPoolSize() {
  const cores = globalThis.navigator?.hardwareConcurrency;
  return Math.max(1, Math.min(4, Number.isSafeInteger(cores) && cores > 1 ? cores - 1 : 2));
}

function createCpuWorker() {
  if (typeof Worker !== 'function') throw new Error('Web Workers are unavailable in this environment.');
  return new Worker(new URL('./cpu_worker.js', import.meta.url), { type: 'module', name: 'fracta-cpu-worker' });
}
