import { validateRenderFrame } from '../engines/render_contract.js';
import { PaletteManager } from '../palettes/palette_manager.js';

function callback(value, name) {
  if (value !== undefined && typeof value !== 'function') throw new TypeError(`${name} must be a function.`);
}

/** Coordinates a compute engine and the canvas surface that displays its frames. */
export class Renderer {
  #engine;
  #canvasManager;
  #initialized = false;
  #activeRenderId;
  #paletteManager;
  #paletteConfig;
  #lastFrame;
  #tileFrames = new Map();
  #cancelPromise;

  constructor({ engine, canvasManager, paletteManager = new PaletteManager() }) {
    if (!engine || typeof engine.render !== 'function' || typeof engine.cancel !== 'function' || typeof engine.dispose !== 'function') {
      throw new TypeError('A valid compute engine is required.');
    }
    if (!canvasManager || typeof canvasManager.resize !== 'function' || typeof canvasManager.initialize !== 'function') {
      throw new TypeError('A valid canvas manager is required.');
    }
    if (!paletteManager || typeof paletteManager.colorize !== 'function' || typeof paletteManager.validateConfig !== 'function') {
      throw new TypeError('A valid palette manager is required.');
    }
    this.#engine = engine;
    this.#canvasManager = canvasManager;
    this.#paletteManager = paletteManager;
    this.#paletteConfig = paletteManager.validateConfig();
  }

  get canvas() {
    return this.#canvasManager.canvas;
  }

  get engine() {
    return this.#engine;
  }

  get paletteManager() {
    return this.#paletteManager;
  }

  get viewport() {
    return this.#canvasManager.renderSize;
  }

  getViewport() {
    return this.#canvasManager.renderSize;
  }

  async initialize() {
    if (this.#initialized) return this;
    this.#canvasManager.initialize();
    await this.#engine.initialize();
    this.#initialized = true;
    return this;
  }

  resize(width, height, renderScale) {
    if (!this.#initialized) throw new Error('Renderer is not initialized.');
    return this.#canvasManager.resize(width, height, renderScale);
  }

  setPalette(config) {
    this.#paletteConfig = this.#paletteManager.validateConfig(config);
    if (this.#initialized && typeof this.#engine.setPalette === 'function') {
      this.#engine.setPalette(this.#paletteConfig, this.#paletteManager);
    }
    if (this.#initialized && this.#lastFrame) this.#drawFrame(this.#lastFrame, this.#lastFrame.renderId);
    else if (this.#initialized) {
      for (const frame of this.#tileFrames.values()) this.#drawFrame(frame, frame.renderId);
    }
    return this;
  }

  async render(request, callbacks = {}) {
    if (!this.#initialized) throw new Error('Renderer is not initialized.');
    if (!request || typeof request !== 'object') throw new TypeError('request must be an object.');
    for (const [name, value] of Object.entries(callbacks)) callback(value, name);

    const target = request.target;
    if (target && this.#canvasManager.canvas
        && (this.#canvasManager.canvas.width !== target.width || this.#canvasManager.canvas.height !== target.height)) {
      this.#clearCachedFrames();
    }
    const cancellation = this.#cancelPromise;
    if (cancellation) await cancellation;
    if (this.#activeRenderId !== undefined) await this.#engine.cancel(this.#activeRenderId);
    const renderId = request.renderId;
    this.#activeRenderId = renderId;
    let drawn = false;
    let errorReported = false;

    let result;
    try {
      result = await this.#engine.render(request, {
        onProgress: (progress) => {
          if (this.#activeRenderId === renderId) callbacks.onProgress?.(progress);
        },
        onFrame: (frame) => {
          if (this.#activeRenderId !== renderId) return;
          this.#drawFrame(frame, renderId);
          drawn = true;
          callbacks.onFrame?.(frame);
        },
        onError: (error) => {
          if (this.#activeRenderId === renderId) {
            errorReported = true;
            callbacks.onError?.(error);
          }
        },
      });

      if (this.#activeRenderId === renderId) {
        if (!drawn && result.status === 'completed' && result.frame) this.#drawFrame(result.frame, renderId);
        if (result.status === 'failed' && !errorReported) callbacks.onError?.(result.error);
      }
      return result;
    } finally {
      if (this.#activeRenderId === renderId) this.#activeRenderId = undefined;
    }
  }

  async cancel() {
    const activeRenderId = this.#activeRenderId;
    if (activeRenderId !== undefined) {
      this.#activeRenderId = undefined;
      const previous = this.#cancelPromise;
      const cancellation = (async () => {
        if (previous) await previous;
        await this.#engine.cancel(activeRenderId);
      })();
      this.#cancelPromise = cancellation;
    }

    const cancellation = this.#cancelPromise;
    if (cancellation) await cancellation;
    if (this.#cancelPromise === cancellation) this.#cancelPromise = undefined;
  }

  async dispose() {
    try {
      await this.cancel();
    } finally {
      try {
        await this.#engine.dispose();
      } finally {
        this.#canvasManager.dispose();
        this.#initialized = false;
      }
    }
  }

  #drawFrame(frame, expectedRenderId) {
    const validated = validateRenderFrame(frame, expectedRenderId);
    const context = this.#canvasManager.context;
    const canvas = this.#canvasManager.canvas;
    if (!context || !canvas) throw new Error('Canvas surface is unavailable.');
    const image = context.createImageData(validated.width, validated.height);
    image.data.set(this.#paletteManager.colorize(validated, this.#paletteConfig));
    const tile = validated.tile;
    if (tile === undefined) {
      if (canvas.width !== validated.width || canvas.height !== validated.height) {
        throw new RangeError('Frame dimensions do not match the canvas drawing buffer.');
      }
      context.putImageData(image, 0, 0);
      this.#lastFrame = validated;
      this.#tileFrames.clear();
      return;
    }
    if (!tile || typeof tile !== 'object' || !Number.isSafeInteger(tile.x) || tile.x < 0
        || !Number.isSafeInteger(tile.y) || tile.y < 0
        || tile.x + validated.width > canvas.width || tile.y + validated.height > canvas.height) {
      throw new RangeError('Frame tile is invalid or exceeds the canvas drawing buffer.');
    }
    context.putImageData(image, tile.x, tile.y);
    this.#tileFrames.set(`${tile.x}:${tile.y}`, validated);
  }

  #clearCachedFrames() {
    this.#lastFrame = undefined;
    this.#tileFrames.clear();
  }
}
