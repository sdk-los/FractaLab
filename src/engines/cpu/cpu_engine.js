import { burningShip } from '../../fractals/burning_ship.js';
import { julia } from '../../fractals/julia.js';
import { mandelbrot } from '../../fractals/mandelbrot.js';
import { multibrot } from '../../fractals/multibrot.js';
import { newton } from '../../fractals/newton.js';
import { tricorn } from '../../fractals/tricorn.js';
import { normalizedToComplex } from '../../math/coordinates.js';
import { EngineError, EngineInterface } from '../engine_interface.js';
import { createRenderResult, RENDER_FRAME_SCHEMA, validateRenderRequest } from '../render_contract.js';
import { CpuWorkerPool } from './worker_pool.js';
import { TileScheduler } from './tile_scheduler.js';

const STATUS_CODES = Object.freeze({ escaped: 0, bounded: 1, converged: 2, not_converged: 3, singular: 4, invalid: 5 });
const MAX_PIXELS = 16_777_216;
const TILE_SIZE = 64;
const yieldToHost = () => new Promise((resolve) => setTimeout(resolve, 0));

/** CPU reference engine backed by a browser worker pool when available. */
export class CpuEngine extends EngineInterface {
  #initialized = false;
  #disposed = false;
  #cancelled = new Set();
  #activeRenders = new Map();
  #workerPool;

  constructor({ workerPool, workerCount } = {}) {
    super();
    this.#workerPool = workerPool === undefined
      ? (typeof Worker === 'function' ? new CpuWorkerPool({ size: workerCount }) : null)
      : workerPool;
  }

  async initialize() {
    if (this.#disposed) throw new EngineError('Cannot initialize a disposed CPU engine.', { code: 'ENGINE_DISPOSED', engineId: 'cpu' });
    if (this.#workerPool) {
      try {
        await this.#workerPool.initialize();
      } catch (cause) {
        throw new EngineError('Unable to initialize CPU workers.', { code: 'WORKER_INIT_FAILED', engineId: 'cpu', cause });
      }
    }
    this.#initialized = true;
    return this;
  }

  getCapabilities() {
    return {
      id: 'cpu',
      available: true,
      capabilities: {
        progressiveRendering: true,
        paletteRecoloring: true,
        highResolutionExport: true,
        deepZoom: false,
        distanceEstimation: false,
        cancellation: 'batch',
      },
      limits: { maxWidth: 8192, maxHeight: 8192, maxPixels: MAX_PIXELS, maxIterations: 10_000_000 },
    };
  }

  async render(rawRequest, callbacks = {}) {
    if (!this.#initialized || this.#disposed) throw new EngineError('CPU engine is not initialized.', { code: 'ENGINE_NOT_READY', engineId: 'cpu' });
    const request = validateRenderRequest(rawRequest);
    if (request.target.width > 8192 || request.target.height > 8192 || request.target.width * request.target.height > MAX_PIXELS) {
      throw new EngineError('Render target exceeds CPU engine limits.', { code: 'LIMIT_EXCEEDED', engineId: 'cpu', renderId: request.renderId });
    }
    for (const callbackName of ['onProgress', 'onFrame', 'onError']) {
      if (callbacks[callbackName] !== undefined && typeof callbacks[callbackName] !== 'function') throw new TypeError(`${callbackName} must be a function.`);
    }

    const { width, height } = request.target;
    const count = width * height;
    const iteration = new Uint32Array(count);
    const smoothIteration = new Float32Array(count);
    const status = new Uint8Array(count);
    const rootIndex = request.fractalId === 'newton' ? new Uint8Array(count) : undefined;
    const scheduler = new TileScheduler(width, height, TILE_SIZE);
    this.#activeRenders.set(request.renderId, scheduler);
    const startedAt = globalThis.performance?.now?.() ?? Date.now();
    let completedPixels = 0;

    try {
      if (this.#workerPool) {
        const workerCount = Math.min(this.#workerPool.size, scheduler.totalTiles);
        const runWorker = async () => {
          while (!this.#disposed && !this.#cancelled.has(request.renderId)) {
            const tile = scheduler.next();
            if (!tile) return;
            const result = await this.#workerPool.run({ request, tile });
            if (this.#disposed || this.#cancelled.has(request.renderId)) {
              this.#workerPool.recycle?.(result);
              return;
            }
            if (result.type !== 'result' || result.tileId !== tile.tileId || result.width !== tile.width || result.height !== tile.height) {
              throw new EngineError('CPU worker returned an invalid tile.', { code: 'WORKER_PROTOCOL_ERROR', engineId: 'cpu', renderId: request.renderId });
            }
            copyTile(result, tile, width, iteration, smoothIteration, status, rootIndex);
            callbacks.onFrame?.(createTileFrame(request.renderId, tile, result, rootIndex !== undefined));
            this.#workerPool.recycle?.(result);
            completedPixels += tile.width * tile.height;
            callbacks.onProgress?.({ renderId: request.renderId, completedPixels, totalPixels: count, progress: completedPixels / count });
          }
        };
        await Promise.all(Array.from({ length: workerCount }, runWorker));
        if (this.#disposed || this.#cancelled.has(request.renderId)) {
          this.#cancelled.delete(request.renderId);
          return createRenderResult(request.renderId, 'cancelled', { duration: elapsed(startedAt) });
        }
        const frame = { schema: RENDER_FRAME_SCHEMA, renderId: request.renderId, width, height, data: { iteration, smoothIteration, status, ...(rootIndex ? { rootIndex } : {}) } };
        callbacks.onFrame?.(frame);
        return createRenderResult(request.renderId, 'completed', { duration: elapsed(startedAt), frame, metadata: { engine: 'cpu', width, height, workers: workerCount, tileSize: TILE_SIZE, tileCount: scheduler.totalTiles }, stats: { completedPixels } });
      }
      let tile;
      while ((tile = scheduler.next())) {
        if (this.#disposed || this.#cancelled.has(request.renderId)) {
          this.#cancelled.delete(request.renderId);
          return createRenderResult(request.renderId, 'cancelled', { duration: elapsed(startedAt) });
        }
        for (let localY = 0; localY < tile.height; localY += 1) for (let localX = 0; localX < tile.width; localX += 1) {
          const x = tile.x + localX;
          const y = tile.y + localY;
          const point = normalizedToComplex((x + 0.5) / height - width / (2 * height), height / 2 / height - (y + 0.5) / height, request.viewport);
          const result = evaluate(request, point.re, point.im);
          const index = y * width + x;
          iteration[index] = result.iteration;
          status[index] = STATUS_CODES[result.status] ?? STATUS_CODES.invalid;
          smoothIteration[index] = result.smoothIteration ?? Number.NaN;
          if (rootIndex) rootIndex[index] = result.root >= 0 ? result.root : 255;
        }
        completedPixels += tile.width * tile.height;
        callbacks.onProgress?.({ renderId: request.renderId, completedPixels, totalPixels: count, progress: completedPixels / count });
        callbacks.onFrame?.(createTileFrame(request.renderId, tile, {
          iteration: extractTile(iteration, tile, width),
          smoothIteration: extractTile(smoothIteration, tile, width),
          status: extractTile(status, tile, width),
          ...(rootIndex ? { rootIndex: extractTile(rootIndex, tile, width) } : {}),
        }, rootIndex !== undefined));
        if (scheduler.completedTiles < scheduler.totalTiles) await yieldToHost();
      }

      const frame = {
        schema: RENDER_FRAME_SCHEMA,
        renderId: request.renderId,
        width,
        height,
        data: { iteration, smoothIteration, status, ...(rootIndex ? { rootIndex } : {}) },
      };
      callbacks.onFrame?.(frame);
      return createRenderResult(request.renderId, 'completed', {
        duration: elapsed(startedAt),
        frame,
        metadata: { engine: 'cpu', width, height },
        stats: { completedPixels },
      });
    } catch (error) {
      callbacks.onError?.(error);
      return createRenderResult(request.renderId, 'failed', { duration: elapsed(startedAt), error });
    } finally {
      this.#activeRenders.delete(request.renderId);
      this.#cancelled.delete(request.renderId);
    }
  }

  async cancel(renderId) {
    if (!Number.isSafeInteger(renderId) || renderId <= 0) throw new RangeError('renderId must be a positive safe integer.');
    this.#cancelled.add(renderId);
    this.#activeRenders.get(renderId)?.cancel();
    this.#workerPool?.cancelRender?.(renderId);
    return true;
  }

  async dispose() {
    this.#disposed = true;
    for (const scheduler of this.#activeRenders.values()) scheduler.cancel();
    this.#initialized = false;
    this.#cancelled.clear();
    await this.#workerPool?.dispose();
  }
}

function copyTile(result, tile, frameWidth, iteration, smoothIteration, status, rootIndex) {
  for (let row = 0; row < tile.height; row += 1) {
    const source = row * tile.width;
    const destination = (tile.y + row) * frameWidth + tile.x;
    iteration.set(result.iteration.subarray(source, source + tile.width), destination);
    smoothIteration.set(result.smoothIteration.subarray(source, source + tile.width), destination);
    status.set(result.status.subarray(source, source + tile.width), destination);
    if (rootIndex && result.rootIndex) rootIndex.set(result.rootIndex.subarray(source, source + tile.width), destination);
  }
}

function createTileFrame(renderId, tile, source, hasRootIndex) {
  const data = {
    iteration: source.iteration.slice(),
    smoothIteration: source.smoothIteration.slice(),
    status: source.status.slice(),
  };
  if (hasRootIndex) data.rootIndex = source.rootIndex.slice();
  return {
    schema: RENDER_FRAME_SCHEMA,
    renderId,
    width: tile.width,
    height: tile.height,
    data,
    tile: { x: tile.x, y: tile.y },
  };
}

function extractTile(values, tile, frameWidth) {
  const result = new values.constructor(tile.width * tile.height);
  for (let row = 0; row < tile.height; row += 1) {
    const source = (tile.y + row) * frameWidth + tile.x;
    result.set(values.subarray(source, source + tile.width), row * tile.width);
  }
  return result;
}

function elapsed(startedAt) {
  return Math.max(0, (globalThis.performance?.now?.() ?? Date.now()) - startedAt);
}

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
    default: throw new EngineError(`Unsupported fractal: ${fractalId}.`, { code: 'UNSUPPORTED_FRACTAL', engineId: 'cpu', renderId: request.renderId });
  }
}
