import { describe, expect, it } from 'vitest';
import { CpuWorkerPool } from '../src/engines/cpu/worker_pool.js';
import { CpuEngine } from '../src/engines/cpu/cpu_engine.js';
import { CPU_WORKER_PROTOCOL, createWorkerMessage, isWorkerMessage } from '../src/engines/cpu/worker_protocol.js';

class FakeWorker {
  listeners = new Map();
  messages = [];
  terminated = false;

  addEventListener(type, callback) {
    this.listeners.set(type, callback);
  }

  removeEventListener(type) {
    this.listeners.delete(type);
  }

  postMessage(message) {
    this.messages.push(message);
    queueMicrotask(() => this.listeners.get('message')?.({ data: { protocol: CPU_WORKER_PROTOCOL, type: 'result', taskId: message.taskId, value: message.value } }));
  }

  terminate() {
    this.terminated = true;
  }
}

describe('CPU worker protocol and pool', () => {
  it('validates protocol envelopes', () => {
    const message = createWorkerMessage('render-chunk', 'task-1', { startRow: 0 });
    expect(message).toMatchObject({ protocol: CPU_WORKER_PROTOCOL, type: 'render-chunk', taskId: 'task-1' });
    expect(isWorkerMessage(message)).toBe(true);
    expect(isWorkerMessage({ ...message, protocol: 'other' })).toBe(false);
    expect(() => createWorkerMessage('unknown', 'task-1')).toThrow(RangeError);
  });

  it('dispatches tasks to available workers and terminates them on dispose', async () => {
    const workers = [];
    const pool = new CpuWorkerPool({ size: 2, workerFactory: () => { const worker = new FakeWorker(); workers.push(worker); return worker; } });
    await pool.initialize();
    const results = await Promise.all([pool.run({ value: 1 }), pool.run({ value: 2 }), pool.run({ value: 3 })]);
    expect(results.map((result) => result.value)).toEqual([1, 2, 3]);
    expect(workers.map((worker) => worker.messages.length)).toEqual([2, 1]);
    await pool.dispose();
    expect(workers.every((worker) => worker.terminated)).toBe(true);
    await expect(pool.run({})).rejects.toThrow('disposed');
  });

  it('rejects invalid pool sizes', () => {
    expect(() => new CpuWorkerPool({ size: 0 })).toThrow(RangeError);
  });

  it('splits a CPU frame across workers and combines typed results', async () => {
    const tasks = [];
    const pool = {
      size: 2,
      initialize: async () => {},
      run: async ({ tile }) => {
        tasks.push(tile);
        const count = tile.width * tile.height;
        return { type: 'result', tileId: tile.tileId, width: tile.width, height: tile.height, iteration: new Uint32Array(count).fill(tile.tileId + 1), smoothIteration: new Float32Array(count), status: new Uint8Array(count) };
      },
      dispose: async () => {},
    };
    const engine = new CpuEngine({ workerPool: pool });
    await engine.initialize();
    const result = await engine.render({
      renderId: 7,
      fractalId: 'mandelbrot',
      parameters: { maxIterations: 20 },
      viewport: { centerRe: 0, centerIm: 0, verticalSpan: 2, aspectRatio: 1 },
      precision: { mode: 'standard' },
      quality: { level: 'normal' },
      target: { width: 2, height: 4 },
    });
    expect(tasks).toEqual([expect.objectContaining({ x: 0, y: 0, width: 2, height: 4 })]);
    expect(Array.from(result.frame.data.iteration)).toEqual(Array(8).fill(1));
    expect(result.metadata.tileCount).toBe(1);
    await engine.dispose();
  });
});
