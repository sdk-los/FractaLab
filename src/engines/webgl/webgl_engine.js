import fullscreenVertex from './shaders/fullscreen.vert.glsl?raw';
import fractalFragment from './shaders/fractals.frag.glsl?raw';
import paletteFragment from './shaders/palette.frag.glsl?raw';
import { EngineError, EngineInterface } from '../engine_interface.js';
import { createRenderResult, RENDER_FRAME_SCHEMA, validateRenderRequest } from '../render_contract.js';
import { PaletteManager } from '../../palettes/palette_manager.js';
import { WebGLResourceManager } from './resource_manager.js';
import { WebGLShaderManager } from './shader_manager.js';

const DEFAULT_MAX_ITERATIONS = 10_000;
const DEFAULT_MAX_PIXELS = 16_777_216;
const FRACTAL_IDS = Object.freeze({
  mandelbrot: 0,
  julia: 1,
  'burning-ship': 2,
  tricorn: 3,
  multibrot: 4,
  newton: 5,
});
const DEFAULT_JULIA_RE = -0.8;
const DEFAULT_JULIA_IM = 0.156;
const DEFAULT_MULTIBROT_DEGREE = 2;
const DEFAULT_NEWTON_EPSILON = 1e-6;
const DEFAULT_NEWTON_SINGULARITY_THRESHOLD = 1e-20;

/** WebGL2 engine lifecycle, capability detection and GPU resource ownership. */
export class WebGL2Engine extends EngineInterface {
  #canvas;
  #context;
  #resourceManager;
  #shaderManager;
  #program;
  #paletteProgram;
  #vertexArray;
  #buffer;
  #fieldTexture;
  #paletteTexture;
  #framebuffer;
  #paletteManager;
  #paletteConfig;
  #fieldWidth = 0;
  #fieldHeight = 0;
  #lastWidth = 0;
  #lastHeight = 0;
  #initialized = false;
  #disposed = false;
  #contextLost = false;
  #available = false;
  #limits = {};
  #listenersAttached = false;
  #onError;

  constructor({ canvas, context, resourceManager, shaderManager, paletteManager, onError } = {}) {
    super();
    this.#canvas = canvas;
    this.#context = context;
    this.#resourceManager = resourceManager;
    this.#shaderManager = shaderManager;
    if (paletteManager !== undefined
        && (!paletteManager || typeof paletteManager.validateConfig !== 'function'
          || typeof paletteManager.colorize !== 'function' || typeof paletteManager.getPalette !== 'function')) {
      throw new TypeError('A compatible palette manager is required.');
    }
    this.#paletteManager = paletteManager ?? new PaletteManager();
    this.#paletteConfig = this.#paletteManager.validateConfig();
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
      gl.getExtension?.('EXT_color_buffer_float');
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
        paletteRecoloring: true,
        highResolutionExport: false,
        deepZoom: false,
        distanceEstimation: false,
        cancellation: 'none',
      },
      limits: { ...this.#limits },
    };
  }

  async render(rawRequest, callbacks = {}) {
    if (!this.#initialized || this.#disposed || this.#contextLost) {
      throw new EngineError('WebGL2 engine is not initialized.', { code: 'ENGINE_NOT_READY', engineId: 'webgl2' });
    }
    const request = validateRenderRequest(rawRequest);
    for (const callbackName of ['onProgress', 'onFrame', 'onError']) {
      if (callbacks[callbackName] !== undefined && typeof callbacks[callbackName] !== 'function') {
        throw new TypeError(`${callbackName} must be a function.`);
      }
    }
    if (!Object.hasOwn(FRACTAL_IDS, request.fractalId)) {
      throw new EngineError(`Unsupported fractal: ${request.fractalId}.`, {
        code: 'UNSUPPORTED_FRACTAL',
        engineId: 'webgl2',
        renderId: request.renderId,
      });
    }
    const { width, height } = request.target;
    if (width > this.#limits.maxWidth || height > this.#limits.maxHeight || width * height > this.#limits.maxPixels) {
      throw new EngineError('Render target exceeds WebGL2 engine limits.', {
        code: 'LIMIT_EXCEEDED',
        engineId: 'webgl2',
        renderId: request.renderId,
      });
    }

    const maxIterations = request.parameters.maxIterations ?? 500;
    const escapeRadius = request.parameters.escapeRadius ?? 2;
    if (!Number.isSafeInteger(maxIterations) || maxIterations < 1 || maxIterations > this.#limits.maxIterations) {
      throw new RangeError(`parameters.maxIterations must be an integer from 1 to ${this.#limits.maxIterations}.`);
    }
    if (typeof escapeRadius !== 'number' || !Number.isFinite(escapeRadius) || escapeRadius <= 0) {
      throw new RangeError('parameters.escapeRadius must be a finite number greater than 0.');
    }
    const fractalParameters = this.#validateFractalParameters(request);

    const startedAt = globalThis.performance?.now?.() ?? Date.now();
    try {
      const gl = this.#context;
      const canvas = this.#canvas ?? gl.canvas;
      if (canvas) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      this.#resizeFieldTexture(gl, width, height);
      this.#drawMathPass(gl, request, maxIterations, escapeRadius, fractalParameters);
      this.#drawPalettePass(gl, width, height);
      const frame = decodeField(
        request.renderId,
        request.fractalId,
        width,
        height,
        this.#readField(gl, width, height),
      );
      this.#lastWidth = width;
      this.#lastHeight = height;
      gl.flush?.();
      callbacks.onFrame?.(frame);
      callbacks.onProgress?.({
        renderId: request.renderId,
        completedPixels: width * height,
        totalPixels: width * height,
        progress: 1,
      });
      return createRenderResult(request.renderId, 'completed', {
        duration: elapsed(startedAt),
        frame,
        metadata: { engine: 'webgl2', width, height },
        stats: { completedPixels: width * height },
      });
    } catch (cause) {
      const error = cause instanceof EngineError
        ? cause
        : new EngineError('Unable to render Mandelbrot with WebGL2.', {
          code: 'WEBGL2_RENDER_FAILED',
          engineId: 'webgl2',
          renderId: request.renderId,
          cause,
        });
      callbacks.onError?.(error);
      return createRenderResult(request.renderId, 'failed', { duration: elapsed(startedAt), error });
    }
  }

  async cancel(_renderId) {
    // WebGL2 renders synchronously, so there is no in-flight work to cancel.
    // Report "not cancelled" instead of throwing so the renderer can start a new frame.
    return false;
  }

  setPalette(config, paletteManager = this.#paletteManager) {
    if (!paletteManager || typeof paletteManager.validateConfig !== 'function'
        || typeof paletteManager.colorize !== 'function' || typeof paletteManager.getPalette !== 'function') {
      throw new TypeError('A compatible palette manager is required.');
    }
    this.#paletteManager = paletteManager;
    this.#paletteConfig = paletteManager.validateConfig(config);
    if (this.#initialized) {
      this.#updatePaletteTexture(this.#context);
      if (this.#lastWidth && this.#lastHeight) this.#drawPalettePass(this.#context, this.#lastWidth, this.#lastHeight);
    }
    return this;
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
    if (this.#canvas && typeof this.#canvas.getContext === 'function') {
      const context = this.#canvas.getContext('webgl2');
      if (context) return context;
    }
    const offscreen = globalThis.document?.createElement?.('canvas');
    const context = offscreen?.getContext?.('webgl2');
    if (!context) {
      throw new EngineError('WebGL2 context is unavailable.', { code: 'CONTEXT_UNAVAILABLE', engineId: 'webgl2' });
    }
    this.#canvas = offscreen;
    return context;
  }

  #readField(gl, width, height) {
    const field = new Float32Array(width * height * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#framebuffer);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, field);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return field;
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
    this.#program = this.#shaderManager.createProgram(fullscreenVertex, fractalFragment);
    this.#paletteProgram = this.#shaderManager.createProgram(fullscreenVertex, paletteFragment);
    this.#vertexArray = this.#resourceManager.createVertexArray();
    this.#buffer = this.#resourceManager.createBuffer();
    this.#fieldTexture = this.#resourceManager.createTexture();
    this.#paletteTexture = this.#resourceManager.createTexture();
    this.#framebuffer = this.#resourceManager.createFramebuffer();
    gl.bindVertexArray(this.#vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(this.#program, 'aPosition');
    if (position >= 0) {
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.#configureTexture(gl, this.#fieldTexture);
    this.#configureTexture(gl, this.#paletteTexture);
    this.#updatePaletteTexture(gl);
    this.#fieldWidth = 0;
    this.#fieldHeight = 0;
  }

  #configureTexture(gl, texture) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  #resizeFieldTexture(gl, width, height) {
    if (this.#fieldWidth === width && this.#fieldHeight === height) return;
    gl.bindTexture(gl.TEXTURE_2D, this.#fieldTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.#fieldTexture, 0);
    if (gl.checkFramebufferStatus?.(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new EngineError('Unable to attach the WebGL intermediate texture.', {
        code: 'FRAMEBUFFER_INCOMPLETE',
        engineId: 'webgl2',
      });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.#fieldWidth = width;
    this.#fieldHeight = height;
  }

  #drawMathPass(gl, request, maxIterations, escapeRadius, parameters) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#framebuffer);
    gl.viewport(0, 0, request.target.width, request.target.height);
    gl.useProgram(this.#program);
    gl.bindVertexArray(this.#vertexArray);
    const uniforms = this.#shaderManager.getUniformLocations(this.#program, [
      'uCenter',
      'uVerticalSpan',
      'uAspectRatio',
      'uMaxIterations',
      'uEscapeRadius',
      'uFractalId',
      'uJulia',
      'uMultibrotDegree',
      'uNewtonEpsilon',
      'uNewtonSingularityThreshold',
    ]);
    gl.uniform2f(uniforms.uCenter, request.viewport.centerRe, request.viewport.centerIm);
    gl.uniform1f(uniforms.uVerticalSpan, request.viewport.verticalSpan);
    gl.uniform1f(uniforms.uAspectRatio, request.viewport.aspectRatio);
    gl.uniform1i(uniforms.uMaxIterations, maxIterations);
    gl.uniform1f(uniforms.uEscapeRadius, escapeRadius);
    gl.uniform1i(uniforms.uFractalId, FRACTAL_IDS[request.fractalId]);
    gl.uniform2f(uniforms.uJulia, parameters.juliaRe, parameters.juliaIm);
    gl.uniform1i(uniforms.uMultibrotDegree, parameters.multibrotDegree);
    gl.uniform1f(uniforms.uNewtonEpsilon, parameters.newtonEpsilon);
    gl.uniform1f(uniforms.uNewtonSingularityThreshold, parameters.newtonSingularityThreshold);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  #drawPalettePass(gl, width, height) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.#paletteProgram);
    gl.bindVertexArray(this.#vertexArray);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#fieldTexture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.#paletteTexture);
    const uniforms = this.#shaderManager.getUniformLocations(this.#paletteProgram, [
      'uFieldTexture',
      'uPaletteTexture',
      'uInsideColor',
      'uPaletteOffset',
      'uSaturation',
      'uBrightness',
      'uInvert',
      'uRoot0',
      'uRoot1',
      'uRoot2',
      'uNotConverged',
      'uSingular',
      'uInvalid',
    ]);
    gl.uniform1i(uniforms.uFieldTexture, 0);
    gl.uniform1i(uniforms.uPaletteTexture, 1);
    const inside = this.#paletteManager.getPalette(this.#paletteConfig.name).inside;
    gl.uniform3f(uniforms.uInsideColor, inside[0] / 255, inside[1] / 255, inside[2] / 255);
    gl.uniform1f(uniforms.uPaletteOffset, this.#paletteConfig.offset);
    gl.uniform1f(uniforms.uSaturation, this.#paletteConfig.saturation);
    gl.uniform1f(uniforms.uBrightness, this.#paletteConfig.brightness);
    gl.uniform1i(uniforms.uInvert, this.#paletteConfig.invert ? 1 : 0);
    const palette = this.#paletteManager.getPalette(this.#paletteConfig.name);
    gl.uniform3f(uniforms.uRoot0, ...palette.roots[0].map((channel) => channel / 255));
    gl.uniform3f(uniforms.uRoot1, ...palette.roots[1].map((channel) => channel / 255));
    gl.uniform3f(uniforms.uRoot2, ...palette.roots[2].map((channel) => channel / 255));
    gl.uniform3f(uniforms.uNotConverged, ...palette.notConverged.map((channel) => channel / 255));
    gl.uniform3f(uniforms.uSingular, ...palette.singular.map((channel) => channel / 255));
    gl.uniform3f(uniforms.uInvalid, ...palette.invalid.map((channel) => channel / 255));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  #updatePaletteTexture(gl) {
    const iteration = new Uint32Array(256);
    const smoothIteration = new Float32Array(256);
    const status = new Uint8Array(256);
    for (let index = 0; index < 256; index += 1) smoothIteration[index] = index / 255 * 64;
    const pixels = this.#paletteManager.colorize({
      width: 256,
      height: 1,
      data: { iteration, smoothIteration, status },
    }, {
      name: this.#paletteConfig.name,
      offset: 0,
      saturation: 1,
      brightness: 1,
      invert: false,
    });
    gl.bindTexture(gl.TEXTURE_2D, this.#paletteTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  #validateFractalParameters(request) {
    const parameters = request.parameters;
    let juliaRe = DEFAULT_JULIA_RE;
    let juliaIm = DEFAULT_JULIA_IM;
    let multibrotDegree = DEFAULT_MULTIBROT_DEGREE;
    let newtonEpsilon = DEFAULT_NEWTON_EPSILON;
    let newtonSingularityThreshold = DEFAULT_NEWTON_SINGULARITY_THRESHOLD;
    if (request.fractalId === 'julia') {
      juliaRe = parameters.cRe ?? DEFAULT_JULIA_RE;
      juliaIm = parameters.cIm ?? DEFAULT_JULIA_IM;
      if (typeof juliaRe !== 'number' || !Number.isFinite(juliaRe)
          || typeof juliaIm !== 'number' || !Number.isFinite(juliaIm)) {
        throw new RangeError('Julia parameters cRe and cIm must be finite numbers.');
      }
    }
    if (request.fractalId === 'multibrot') {
      multibrotDegree = parameters.degree ?? DEFAULT_MULTIBROT_DEGREE;
      if (!Number.isSafeInteger(multibrotDegree) || multibrotDegree < 2 || multibrotDegree > 6) {
        throw new RangeError('parameters.degree must be an integer from 2 to 6.');
      }
    }
    if (request.fractalId === 'newton') {
      newtonEpsilon = parameters.epsilon ?? DEFAULT_NEWTON_EPSILON;
      newtonSingularityThreshold = parameters.singularityThreshold ?? DEFAULT_NEWTON_SINGULARITY_THRESHOLD;
      if (typeof newtonEpsilon !== 'number' || !Number.isFinite(newtonEpsilon) || newtonEpsilon <= 0
          || typeof newtonSingularityThreshold !== 'number'
          || !Number.isFinite(newtonSingularityThreshold) || newtonSingularityThreshold <= 0
          || !Number.isFinite(newtonEpsilon * newtonEpsilon) || newtonEpsilon * newtonEpsilon === 0) {
        throw new RangeError('Newton parameters epsilon and singularityThreshold must be finite numbers greater than 0.');
      }
    }
    return { juliaRe, juliaIm, multibrotDegree, newtonEpsilon, newtonSingularityThreshold };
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
    this.#lastWidth = 0;
    this.#lastHeight = 0;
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

function decodeField(renderId, fractalId, width, height, field) {
  const count = width * height;
  const iteration = new Uint32Array(count);
  const smoothIteration = new Float32Array(count);
  const status = new Uint8Array(count);
  const rootIndex = new Uint8Array(count);
  for (let row = 0; row < height; row += 1) {
    const sourceRow = height - 1 - row;
    for (let column = 0; column < width; column += 1) {
      const index = row * width + column;
      const offset = (sourceRow * width + column) * 4;
      const smooth = field[offset];
      smoothIteration[index] = smooth;
      iteration[index] = Number.isFinite(smooth) && smooth > 0 ? Math.floor(smooth) : 0;
      status[index] = Math.round(field[offset + 1]);
      rootIndex[index] = Math.round(field[offset + 2]);
    }
  }
  const data = { iteration, smoothIteration, status };
  if (fractalId === 'newton') data.rootIndex = rootIndex;
  return { schema: RENDER_FRAME_SCHEMA, renderId, width, height, data };
}

function elapsed(startedAt) {
  return Math.max(0, (globalThis.performance?.now?.() ?? Date.now()) - startedAt);
}
