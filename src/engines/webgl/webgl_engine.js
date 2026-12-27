import fullscreenVertex from './shaders/fullscreen.vert.glsl?raw';
import passthroughFragment from './shaders/passthrough.frag.glsl?raw';
import { EngineError, EngineInterface } from '../engine_interface.js';
import { WebGLResourceManager } from './resource_manager.js';
import { WebGLShaderManager } from './shader_manager.js';

const DEFAULT_MAX_ITERATIONS = 10_000;
const DEFAULT_MAX_PIXELS = 16_777_216;

/** WebGL2 engine lifecycle, capability detection and GPU resource ownership. */
export class WebGL2Engine extends EngineInterface {
  #canvas;
  #context;
  #resourceManager;
  #shaderManager;
  #initialized = false;
  #disposed = false;
  #contextLost = false;
  #available = false;
  #limits = {};
  #listenersAttached = false;
  #onError;

  constructor({ canvas, context, resourceManager, shaderManager, onError } = {}) {
    super();
    this.#canvas = canvas;
    this.#context = context;
    this.#resourceManager = resourceManager;
    this.#shaderManager = shaderManager;
    if (onError !== undefined && typeof onError !== 'function') throw new TypeError('onError must be a function.');
    this.#onError = onError;
  }

  async initialize() {
    if (this.#disposed) throw new EngineError('Cannot initialize a disposed WebGL2 engine.', { code: 'ENGINE_DISPOSED', engineId: 'webgl2' });
    if (this.#initialized) return this;
    const gl = this.#acquireContext();
    this.#context = gl;
    this.#attachContextListeners();
    try {
      this.#checkContext(gl);
      this.#limits = this.#readLimits(gl);
      this.#resourceManager ??= new WebGLResourceManager(gl);
      this.#shaderManager ??= new WebGLShaderManager(gl);
      this.#createInitializationResources(gl);
      this.#available = true;
      this.#initialized = true;
      return this;
    } catch (cause) {
      this.#available = false;
      if (cause instanceof EngineError) throw cause;
      throw new EngineError('Unable to initialize WebGL2.', { code: 'WEBGL2_INIT_FAILED', engineId: 'webgl2', cause });
    }
  }

  getCapabilities() {
    return {
      id: 'webgl2',
      available: this.#available,
      capabilities: {
        progressiveRendering: false,
        paletteRecoloring: false,
        highResolutionExport: false,
        deepZoom: false,
        distanceEstimation: false,
        cancellation: 'none',
      },
      limits: { ...this.#limits },
    };
  }

  async render(_request, _callbacks = {}) {
    throw new EngineError('WebGL2 rendering is not implemented yet.', { code: 'NOT_IMPLEMENTED', engineId: 'webgl2' });
  }

  async cancel(_renderId) {
    throw new EngineError('WebGL2 cancellation is not implemented yet.', { code: 'NOT_IMPLEMENTED', engineId: 'webgl2' });
  }

  async dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#initialized = false;
    this.#available = false;
    this.#detachContextListeners();
    this.#resourceManager?.dispose();
    this.#shaderManager?.dispose();
  }

  #acquireContext() {
    if (this.#context) return this.#context;
    if (!this.#canvas || typeof this.#canvas.getContext !== 'function') {
      throw new EngineError('A canvas with getContext() is required for WebGL2.', { code: 'CONTEXT_UNAVAILABLE', engineId: 'webgl2' });
    }
    const context = this.#canvas.getContext('webgl2');
    if (!context) throw new EngineError('WebGL2 context is unavailable.', { code: 'CONTEXT_UNAVAILABLE', engineId: 'webgl2' });
    return context;
  }

  #checkContext(gl) {
    if (typeof gl.getParameter !== 'function' || typeof gl.getExtension !== 'function') {
      throw new EngineError('The provided context is not a WebGL2 context.', { code: 'INVALID_CONTEXT', engineId: 'webgl2' });
    }
    const version = gl.getParameter(gl.VERSION);
    if (typeof version !== 'string' || !version.includes('WebGL 2')) {
      throw new EngineError('The provided context is not a WebGL2 context.', { code: 'INVALID_CONTEXT', engineId: 'webgl2' });
    }
  }

  #readLimits(gl) {
    const maxTextureSize = positiveParameter(gl, gl.MAX_TEXTURE_SIZE, 2048);
    const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    const maxWidth = positiveValue(viewport?.[0], maxTextureSize);
    const maxHeight = positiveValue(viewport?.[1], maxTextureSize);
    const maxPixels = Math.min(DEFAULT_MAX_PIXELS, maxWidth * maxHeight);
    return {
      maxWidth,
      maxHeight,
      maxPixels,
      maxIterations: DEFAULT_MAX_ITERATIONS,
    };
  }

  #createInitializationResources(gl) {
    const program = this.#shaderManager.createProgram(fullscreenVertex, passthroughFragment);
    const vertexArray = this.#resourceManager.createVertexArray();
    const buffer = this.#resourceManager.createBuffer();
    gl.bindVertexArray(vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'aPosition');
    if (position >= 0) {
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  #attachContextListeners() {
    if (this.#listenersAttached || !this.#canvas || typeof this.#canvas.addEventListener !== 'function') return;
    this.#canvas.addEventListener('webglcontextlost', this.#onContextLost);
    this.#canvas.addEventListener('webglcontextrestored', this.#onContextRestored);
    this.#listenersAttached = true;
  }

  #detachContextListeners() {
    if (!this.#listenersAttached || !this.#canvas || typeof this.#canvas.removeEventListener !== 'function') return;
    this.#canvas.removeEventListener('webglcontextlost', this.#onContextLost);
    this.#canvas.removeEventListener('webglcontextrestored', this.#onContextRestored);
    this.#listenersAttached = false;
  }

  #onContextLost = (event) => {
    event.preventDefault?.();
    this.#contextLost = true;
    this.#available = false;
    this.#initialized = false;
    this.#resourceManager?.clear();
    this.#shaderManager?.clear();
  };

  #onContextRestored = () => {
    if (this.#disposed || !this.#contextLost) return;
    void this.#restoreContext();
  };

  async #restoreContext() {
    try {
      this.#contextLost = false;
      this.#checkContext(this.#context);
      this.#limits = this.#readLimits(this.#context);
      this.#createInitializationResources(this.#context);
      this.#available = true;
      this.#initialized = true;
    } catch (cause) {
      this.#available = false;
      this.#initialized = false;
      this.#onError?.(cause);
    }
  }
}

export { WebGL2Engine as WebGLEngine };

function positiveParameter(gl, parameter, fallback) {
  const value = gl.getParameter(parameter);
  return positiveValue(value, fallback);
}

function positiveValue(value, fallback) {
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}
