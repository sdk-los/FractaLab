import { burningShip } from '../../fractals/burning_ship.js';
import { julia } from '../../fractals/julia.js';
import { mandelbrot } from '../../fractals/mandelbrot.js';
import { multibrot } from '../../fractals/multibrot.js';
import { newton } from '../../fractals/newton.js';
import { tricorn } from '../../fractals/tricorn.js';
import { normalizedToComplex } from '../../math/coordinates.js';
import { CPU_WORKER_PROTOCOL } from './worker_protocol.js';

const STATUS_CODES = Object.freeze({ escaped: 0, bounded: 1, converged: 2, not_converged: 3, singular: 4, invalid: 5 });
const recycledBuffers = new Map();

self.addEventListener('message', ({ data }) => {
  if (!data || data.protocol !== CPU_WORKER_PROTOCOL) return;
  if (data.type === 'recycle-buffers') {
    for (const entry of data.buffers ?? []) if (entry?.buffer instanceof ArrayBuffer) recycledBuffers.set(`${entry.kind}:${entry.buffer.byteLength}`, entry.buffer);
    return;
  }
  if (data.type !== 'render-chunk') return;
  const { request, tile } = data;
  try {
    const { width, height } = request.target;
    const count = tile.width * tile.height;
    const take = (kind, Type) => {
      const key = `${kind}:${count * Type.BYTES_PER_ELEMENT}`;
      const buffer = recycledBuffers.get(key);
      if (buffer) recycledBuffers.delete(key);
      return buffer ? new Type(buffer) : new Type(count);
    };
    const iteration = take('iteration', Uint32Array);
    const smoothIteration = take('smoothIteration', Float32Array);
    const status = take('status', Uint8Array);
    const rootIndex = request.fractalId === 'newton' ? take('rootIndex', Uint8Array) : undefined;
    for (let localY = 0; localY < tile.height; localY += 1) {
      const y = tile.y + localY;
      for (let localX = 0; localX < tile.width; localX += 1) {
        const x = tile.x + localX;
        const point = normalizedToComplex((x + 0.5) / height - width / (2 * height), height / 2 / height - (y + 0.5) / height, request.viewport);
        const result = evaluate(request, point.re, point.im);
        const index = localY * tile.width + localX;
        iteration[index] = result.iteration;
        status[index] = STATUS_CODES[result.status] ?? STATUS_CODES.invalid;
        smoothIteration[index] = result.smoothIteration ?? Number.NaN;
        if (rootIndex) rootIndex[index] = result.root >= 0 ? result.root : 255;
      }
    }
    const buffers = [iteration.buffer, smoothIteration.buffer, status.buffer];
    if (rootIndex) buffers.push(rootIndex.buffer);
    self.postMessage({ protocol: CPU_WORKER_PROTOCOL, type: 'result', taskId: data.taskId, tileId: tile.tileId, width: tile.width, height: tile.height, iteration, smoothIteration, status, ...(rootIndex ? { rootIndex } : {}) }, buffers);
  } catch (error) {
    self.postMessage({ protocol: CPU_WORKER_PROTOCOL, type: 'error', taskId: data.taskId, error: { name: error?.name ?? 'Error', message: error?.message ?? String(error), code: error?.code } });
  }
});

function evaluate(request, re, im) {
  const { parameters, fractalId } = request;
  const maxIterations = parameters.maxIterations ?? 500;
  const escapeRadius = parameters.escapeRadius ?? 2;
  switch (fractalId) {
    case 'mandelbrot': return mandelbrot(re, im, maxIterations, escapeRadius);
    case 'julia': return julia(re, im, parameters.cRe ?? -0.8, parameters.cIm ?? 0.156, maxIterations, escapeRadius);
    case 'burning-ship': return burningShip(re, im, maxIterations, escapeRadius);
    case 'tricorn': return tricorn(re, im, maxIterations, escapeRadius);
    case 'multibrot': return multibrot(re, im, maxIterations, parameters.degree ?? 2);
    case 'newton': return newton(re, im, maxIterations, parameters.epsilon, parameters.singularityThreshold);
    default: throw new Error(`Unsupported fractal: ${fractalId}.`);
  }
}
