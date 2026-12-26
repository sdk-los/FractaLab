import { validateRenderFrame, validateRenderRequest } from '../../engines/render_contract.js';
import { PaletteManager } from '../../palettes/palette_manager.js';

const QUALITY_LEVELS = new Set(['low', 'normal', 'high']);
const DEFAULT_TILE_SIZE = 512;
const DEFAULT_MAX_PIXELS = 67_108_864;
const DEFAULT_MAX_MEMORY_BYTES = 512 * 1024 * 1024;
const DEFAULT_MAX_DIMENSION = 8192;

function object(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${name} must be an object.`);
  return value;
}

function dimensions(value) {
  if (typeof value === 'string') {
    const match = /^(\d+)x(\d+)$/i.exec(value.trim());
    if (!match) throw new RangeError('resolution must use the WIDTHxHEIGHT format.');
    return { width: Number(match[1]), height: Number(match[2]) };
  }
  const resolution = object(value, 'resolution');
  return { width: resolution.width, height: resolution.height };
}

function callback(value, name) {
  if (value !== undefined && typeof value !== 'function') throw new TypeError(`${name} must be a function.`);
}

function precisionMode(mode) {
  if (mode === 'double-double') return 'high';
  if (mode === 'perturbation') return 'deep';
  return 'standard';
}

function positiveInteger(value, name) {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`${name} must be a positive safe integer.`);
  return value;
}

function tileViewport(viewport, target, tile) {
  const horizontalSpan = viewport.verticalSpan * target.width / target.height;
  const tileCenterRe = viewport.centerRe + ((tile.x + tile.width / 2) / target.width - 0.5) * horizontalSpan;
  const tileCenterIm = viewport.centerIm + (0.5 - (tile.y + tile.height / 2) / target.height) * viewport.verticalSpan;
  return {
    centerRe: tileCenterRe,
    centerIm: tileCenterIm,
    verticalSpan: viewport.verticalSpan * tile.height / target.height,
  };
}

function createTileLayout(width, height, tileSize) {
  const tiles = [];
  for (let y = 0; y < height; y += tileSize) {
    for (let x = 0; x < width; x += tileSize) {
      tiles.push({
        x,
        y,
        width: Math.min(tileSize, width - x),
        height: Math.min(tileSize, height - y),
      });
    }
  }
  return tiles;
}

/** Estimates the peak managed memory used by a tiled export. */
export function estimateExportResources({ width, height, tileSize = DEFAULT_TILE_SIZE, fractalId } = {}) {
  width = positiveInteger(width, 'width');
  height = positiveInteger(height, 'height');
  tileSize = positiveInteger(tileSize, 'tileSize');
  const pixels = width * height;
  if (!Number.isSafeInteger(pixels)) throw new RangeError('Export target is too large.');
  const tilePixels = Math.min(tileSize * tileSize, pixels);
  const fieldBytesPerPixel = fractalId === 'newton' ? 10 : 9;
  const outputBytes = pixels * 4;
  const tileFrameBytes = tilePixels * fieldBytesPerPixel;
  const tileColorBytes = tilePixels * 4;
  return Object.freeze({
    pixels,
    outputBytes,
    tilePixels,
    tileFrameBytes,
    tileColorBytes,
    peakBytes: outputBytes + tileFrameBytes + tileColorBytes,
    tileCount: createTileLayout(width, height, tileSize).length,
  });
}

/** Creates a render request that is independent from the on-screen preview. */
export function createExportRenderRequest({ renderId, config, resolution, quality }) {
  object(config, 'config');
  object(config.fractal, 'config.fractal');
  object(config.viewport, 'config.viewport');
  object(config.precision, 'config.precision');
  const target = dimensions(resolution);
  if (!QUALITY_LEVELS.has(quality)) throw new RangeError(`Unsupported export quality: ${quality}.`);

  return validateRenderRequest({
    renderId,
    fractalId: config.fractal.fractalId,
    parameters: {
      ...config.fractal.parameters,
      maxIterations: config.fractal.maxIterations,
      escapeRadius: config.fractal.escapeRadius,
    },
    viewport: {
      centerRe: config.viewport.centerRe,
      centerIm: config.viewport.centerIm,
      verticalSpan: config.viewport.verticalSpan,
      aspectRatio: target.width / target.height,
    },
    precision: { mode: precisionMode(config.precision.mode) },
    quality: { level: quality, progressive: false },
    target,
  });
}

function defaultCanvasFactory() {
  if (!globalThis.document?.createElement) throw new Error('Canvas creation is unavailable.');
  return globalThis.document.createElement('canvas');
}

function defaultDownload(blob, filename) {
  const URLApi = globalThis.URL;
  const document = globalThis.document;
  if (!URLApi?.createObjectURL || !document?.createElement) {
    throw new Error('File download is unavailable.');
  }
  const url = URLApi.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body?.append(link);
  link.click();
  link.remove();
  globalThis.setTimeout(() => URLApi.revokeObjectURL(url), 0);
}

function canvasToBlob(canvas) {
  if (typeof canvas.toBlob !== 'function') throw new Error('PNG encoding is unavailable.');
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('PNG encoding failed.'));
      else resolve(blob);
    }, 'image/png');
  });
}

/** Coordinates a separate high-resolution render and PNG download. */
export class ExportManager {
  #engine;
  #paletteManager;
  #renderIdGenerator;
  #canvasFactory;
  #download;
  #activeRenderId;
  #tileSize;
  #maxPixels;
  #maxMemoryBytes;
  #maxWidth;
  #maxHeight;

  constructor({
    engine,
    paletteManager = new PaletteManager(),
    renderIdGenerator,
    canvasFactory = defaultCanvasFactory,
    download = defaultDownload,
    tileSize = DEFAULT_TILE_SIZE,
    maxPixels = DEFAULT_MAX_PIXELS,
    maxMemoryBytes = DEFAULT_MAX_MEMORY_BYTES,
    maxWidth = DEFAULT_MAX_DIMENSION,
    maxHeight = DEFAULT_MAX_DIMENSION,
  }) {
    if (!engine || typeof engine.render !== 'function' || typeof engine.cancel !== 'function') {
      throw new TypeError('A valid compute engine is required.');
    }
    if (!paletteManager || typeof paletteManager.colorize !== 'function' || typeof paletteManager.validateConfig !== 'function') {
      throw new TypeError('A valid palette manager is required.');
    }
    if (!renderIdGenerator || typeof renderIdGenerator.next !== 'function') {
      throw new TypeError('A render id generator is required.');
    }
    if (typeof canvasFactory !== 'function') throw new TypeError('canvasFactory must be a function.');
    if (typeof download !== 'function') throw new TypeError('download must be a function.');
    positiveInteger(tileSize, 'tileSize');
    positiveInteger(maxPixels, 'maxPixels');
    positiveInteger(maxWidth, 'maxWidth');
    positiveInteger(maxHeight, 'maxHeight');
    if (typeof maxMemoryBytes !== 'number' || !Number.isFinite(maxMemoryBytes) || maxMemoryBytes < 1) {
      throw new RangeError('maxMemoryBytes must be a finite number at least 1.');
    }
    this.#engine = engine;
    this.#paletteManager = paletteManager;
    this.#renderIdGenerator = renderIdGenerator;
    this.#canvasFactory = canvasFactory;
    this.#download = download;
    this.#tileSize = tileSize;
    this.#maxPixels = maxPixels;
    this.#maxMemoryBytes = maxMemoryBytes;
    this.#maxWidth = maxWidth;
    this.#maxHeight = maxHeight;
  }

  async export({
    config,
    resolution,
    quality = 'high',
    filename = 'fracta-lab.png',
    onProgress,
  } = {}) {
    callback(onProgress, 'onProgress');
    const renderId = this.#renderIdGenerator.next();
    const request = createExportRenderRequest({ renderId, config, resolution, quality });
    const palette = this.#paletteManager.validateConfig(config.palette);
    const { width, height } = request.target;
    const resources = estimateExportResources({
      width,
      height,
      tileSize: this.#tileSize,
      fractalId: request.fractalId,
    });
    if (width > this.#maxWidth || height > this.#maxHeight) {
      throw new RangeError(`Export dimensions exceed the ${this.#maxWidth}x${this.#maxHeight} limit.`);
    }
    if (resources.pixels > this.#maxPixels) {
      throw new RangeError(`Export target exceeds the ${this.#maxPixels}-pixel limit.`);
    }
    if (resources.peakBytes > this.#maxMemoryBytes) {
      throw new RangeError(`Export requires about ${resources.peakBytes} bytes, exceeding the ${this.#maxMemoryBytes}-byte memory limit.`);
    }
    let frame;
    this.#activeRenderId = renderId;

    try {
      const tiles = createTileLayout(width, height, this.#tileSize);
      let canvas;
      let context;
      let completedPixels = 0;
      for (let tileIndex = 0; tileIndex < tiles.length; tileIndex += 1) {
        const tile = tiles[tileIndex];
        const tileRequest = createExportRenderRequest({
          renderId,
          config: {
            ...config,
            viewport: {
              ...config.viewport,
              ...tileViewport(config.viewport, request.target, tile),
            },
          },
          resolution: { width: tile.width, height: tile.height },
          quality,
        });
        frame = undefined;
        const result = await this.#engine.render(tileRequest, {
          onProgress: (progress) => {
            if (this.#activeRenderId === renderId) {
              const tileCompletedPixels = progress.completedPixels
                ?? (progress.progress ?? 0) * tile.width * tile.height;
              onProgress?.({
                ...progress,
                completedPixels: completedPixels + tileCompletedPixels,
                totalPixels: resources.pixels,
                progress: (completedPixels + tileCompletedPixels) / resources.pixels,
              });
            }
          },
          onFrame: (value) => {
            if (this.#activeRenderId === renderId) frame = validateRenderFrame(value, renderId);
          },
        });

        if (result.status === 'cancelled') return { renderId, status: 'cancelled' };
        if (result.status === 'failed') throw result.error;
        if (result.status !== 'completed') throw new Error(`Unsupported export render status: ${result.status}.`);
        const completedFrame = frame ?? (result.frame ? validateRenderFrame(result.frame, renderId) : undefined);
        if (!completedFrame) throw new Error('Export render completed without a frame.');
        if (completedFrame.width !== tile.width || completedFrame.height !== tile.height) {
          throw new Error('Export render returned a frame with unexpected dimensions.');
        }

        if (!canvas) {
          canvas = this.#canvasFactory();
          if (!canvas || typeof canvas.getContext !== 'function') throw new Error('Export canvas is unavailable.');
          canvas.width = width;
          canvas.height = height;
          context = canvas.getContext('2d', { alpha: false });
          if (!context || typeof context.createImageData !== 'function' || typeof context.putImageData !== 'function') {
            throw new Error('A 2D export canvas context is unavailable.');
          }
        }
        const image = context.createImageData(tile.width, tile.height);
        image.data.set(this.#paletteManager.colorize(completedFrame, palette));
        context.putImageData(image, tile.x, tile.y);
        completedPixels += tile.width * tile.height;
      }

      const blob = await canvasToBlob(canvas);
      this.#download(blob, filename);
      return { renderId, status: 'completed', blob, filename };
    } finally {
      if (this.#activeRenderId === renderId) this.#activeRenderId = undefined;
    }
  }

  async cancel() {
    const renderId = this.#activeRenderId;
    if (renderId === undefined) return false;
    this.#activeRenderId = undefined;
    await this.#engine.cancel(renderId);
    return true;
  }
}
