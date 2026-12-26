export const CPU_WORKER_PROTOCOL = 'fracta-cpu-worker-v1';

export function createWorkerMessage(type, taskId, payload = {}) {
  if (!['render-chunk', 'recycle-buffers', 'result', 'error', 'ready', 'shutdown'].includes(type)) throw new RangeError(`Unsupported CPU worker message: ${type}.`);
  if (typeof taskId !== 'string' || taskId.length === 0) throw new TypeError('taskId must be a non-empty string.');
  return { protocol: CPU_WORKER_PROTOCOL, type, taskId, ...payload };
}

export function isWorkerMessage(message) {
  return Boolean(message && typeof message === 'object' && message.protocol === CPU_WORKER_PROTOCOL && typeof message.type === 'string' && typeof message.taskId === 'string');
}
