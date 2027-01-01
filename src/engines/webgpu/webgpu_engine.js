import { EngineError, EngineInterface } from '../engine_interface.js';
import { createRenderResult, RENDER_FRAME_SCHEMA, validateRenderRequest } from '../render_contract.js';
import { WebGPUDeviceManager } from './device_manager.js';
import { PaletteManager } from '../../palettes/palette_manager.js';
import fractalCompute from './shaders/mandelbrot.compute.wgsl?raw';
import fieldTextureCompute from './shaders/field_texture.compute.wgsl?raw';
import paletteCompute from './shaders/palette.compute.wgsl?raw';

const DEFAULT_MAX_PIXELS = 16_777_216;
const DEFAULT_MAX_ITERATIONS = 10_000;
const WORKGROUP_SIZE = 8;
const UNIFORM_BUFFER_SIZE = 64;
const PIXEL_BUFFER_STRIDE = 16;
const FRACTAL_IDS = Object.freeze({
  mandelbrot: 0,
  julia: 1,
  'burning-ship': 2,
  tricorn: 3,
  multibrot: 4,
  newton: 5,
});
const GPU_BUFFER_USAGE = Object.freeze({
  mapRead: 1,
  mapWrite: 2,
  copySrc: 4,
  copyDst: 8,
  index: 16,
  vertex: 32,
  uniform: 64,
  storage: 128,
  indirect: 256,
  queryResolve: 512,
});
const GPU_TEXTURE_USAGE = Object.freeze({
  copyDst: 2,
  textureBinding: 4,
  storageBinding: 8,
});
const PALETTE_SIZE = 256;
const PALETTE_UNIFORM_SIZE = 80;

/** WebGPU engine lifecycle, adapter/device acquisition and GPU limit reporting. */
export class WebGPUEngine extends EngineInterface {
  #navigator;
  #gpu;
  #deviceManager;
  #onError;
  #initialized = false;
  #disposed = false;
  #available = false;
  #limits = {};
  #pipeline;
  #paletteManager;
  #paletteConfig;
  #paletteEnabled = false;
  #paletteResourcesReady = false;
  #copyPipeline;
  #palettePipeline;
  #uniformBuffer;
  #fieldBuffer;
  #fieldBufferSize = 0;
  #fieldReadbackBuffer;
  #fieldReadbackBufferSize = 0;
  #fieldTexture;
  #fieldTextureWidth = 0;
  #fieldTextureHeight = 0;
  #paletteTexture;
  #paletteUniformBuffer;
  #paletteOutputBuffer;
  #paletteReadbackBuffer;
  #paletteReadbackBufferSize = 0;
  #paletteOutputSize = 0;

  constructor({ navigator, gpu, deviceManager, paletteManager, onError } = {}) {
    super();
    if (navigator !== undefined && (!navigator || typeof navigator !== 'object')) {
      throw new TypeError('navigator must be an object.');
    }
    if (gpu !== undefined && (!gpu || typeof gpu.requestAdapter !== 'function')) {
      throw new TypeError('gpu must provide requestAdapter().');
    }
    if (deviceManager !== undefined
        && (!deviceManager || typeof deviceManager.initialize !== 'function'
          || typeof deviceManager.getLimits !== 'function'
          || typeof deviceManager.dispose !== 'function')) {
      throw new TypeError('A compatible WebGPU device manager is required.');
    }
    if (paletteManager !== undefined
        && (!paletteManager || typeof paletteManager.validateConfig !== 'function'
          || typeof paletteManager.colorize !== 'function' || typeof paletteManager.getPalette !== 'function')) {
      throw new TypeError('A compatible palette manager is required.');
    }
    if (onError !== undefined && typeof onError !== 'function') throw new TypeError('onError must be a function.');
    this.#navigator = navigator;
    this.#gpu = gpu;
    this.#deviceManager = deviceManager;
    this.#paletteManager = paletteManager ?? new PaletteManager();
    this.#paletteConfig = this.#paletteManager.validateConfig();
    this.#onError = onError;
  }

  async initialize() {
    if (this.#disposed) {
      throw new EngineError('Cannot initialize a disposed WebGPU engine.', {
        code: 'ENGINE_DISPOSED',
        engineId: 'webgpu',
      });
    }
    if (this.#initialized) return this;

    try {
      const gpu = this.#gpu
        ?? (this.#navigator !== undefined ? this.#navigator.gpu : globalThis.navigator?.gpu);
      if (!this.#deviceManager && (!gpu || typeof gpu.requestAdapter !== 'function')) {
        throw new EngineError('WebGPU is not available in this browser.', {
          code: 'WEBGPU_UNAVAILABLE',
          engineId: 'webgpu',
        });
      }
      this.#deviceManager ??= new WebGPUDeviceManager(gpu, {
        onError: this.#onError,
        onDeviceLost: this.#onDeviceLost,
      });
      await this.#deviceManager.initialize();
      this.#limits = readLimits(this.#deviceManager.getLimits());
      this.#available = true;
      this.#initialized = true;
      return this;
    } catch (cause) {
      this.#available = false;
      this.#initialized = false;
      if (cause instanceof EngineError) throw cause;
      throw new EngineError('Unable to initialize WebGPU.', {
        code: 'WEBGPU_INIT_FAILED',
        engineId: 'webgpu',
        cause,
      });
    }
  }

  getCapabilities() {
    return {
      id: 'webgpu',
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

  async render(_request, _callbacks = {}) {
    if (!this.#initialized || this.#disposed) {
      throw new EngineError('WebGPU engine is not initialized.', {
        code: 'ENGINE_NOT_READY',
        engineId: 'webgpu',
      });
    }
    const request = validateRenderRequest(_request);
    const callbacks = _callbacks ?? {};
    for (const callbackName of ['onProgress', 'onFrame', 'onError']) {
      if (callbacks[callbackName] !== undefined && typeof callbacks[callbackName] !== 'function') {
        throw new TypeError(`${callbackName} must be a function.`);
      }
    }
    const { width, height } = request.target;
    if (width > this.#limits.maxWidth || height > this.#limits.maxHeight
        || width * height > this.#limits.maxPixels) {
      throw new EngineError('Render target exceeds WebGPU engine limits.', {
        code: 'LIMIT_EXCEEDED',
        engineId: 'webgpu',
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
    if (!Number.isFinite(escapeRadius * escapeRadius)) {
      throw new RangeError('parameters.escapeRadius squared must be finite.');
    }

    let fractalParameters;
    try {
      fractalParameters = validateFractalParameters(request);
    } catch (cause) {
      const error = cause instanceof EngineError ? cause : new EngineError(
        `Invalid parameters for ${request.fractalId}.`,
        {
          code: 'INVALID_FRACTAL_PARAMETERS',
          engineId: 'webgpu',
          renderId: request.renderId,
          cause,
        },
      );
      callbacks.onError?.(error);
      return createRenderResult(request.renderId, 'failed', {
        duration: 0,
        error,
      });
    }

    const startedAt = globalThis.performance?.now?.() ?? Date.now();
    let readbackMapped = false;
    let paletteReadbackMapped = false;
    try {
      const device = this.#deviceManager.getDevice();
      if (!device || typeof device.createBuffer !== 'function' || typeof device.createBindGroup !== 'function') {
        throw new EngineError('The WebGPU device cannot create compute resources.', {
          code: 'INVALID_DEVICE',
          engineId: 'webgpu',
          renderId: request.renderId,
        });
      }
      const pipeline = await this.#getPipeline(device);
      const pixelCount = width * height;
      const outputSize = pixelCount * PIXEL_BUFFER_STRIDE;
      if (outputSize > this.#limits.maxBufferSize
          || outputSize > this.#limits.maxStorageBufferBindingSize) {
        throw new EngineError('Render target exceeds WebGPU buffer limits.', {
          code: 'LIMIT_EXCEEDED',
          engineId: 'webgpu',
          renderId: request.renderId,
        });
      }
      const workgroupsX = Math.ceil(width / WORKGROUP_SIZE);
      const workgroupsY = Math.ceil(height / WORKGROUP_SIZE);
      if (workgroupsX > this.#limits.maxComputeWorkgroupsPerDimension
          || workgroupsY > this.#limits.maxComputeWorkgroupsPerDimension) {
        throw new EngineError('Render target exceeds WebGPU workgroup limits.', {
          code: 'LIMIT_EXCEEDED',
          engineId: 'webgpu',
          renderId: request.renderId,
        });
      }

      const uniformBuffer = this.#getUniformBuffer(device);
      const outputBuffer = this.#getFieldBuffer(device, outputSize);
      const readbackBuffer = this.#getFieldReadbackBuffer(device, outputSize);
      const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniformBuffer } },
          { binding: 1, resource: { buffer: outputBuffer } },
        ],
      });

      const parameters = new ArrayBuffer(UNIFORM_BUFFER_SIZE);
      const parameterView = new DataView(parameters);
      parameterView.setFloat32(0, request.viewport.centerRe, true);
      parameterView.setFloat32(4, request.viewport.centerIm, true);
      parameterView.setFloat32(8, request.viewport.verticalSpan, true);
      parameterView.setFloat32(12, request.viewport.aspectRatio, true);
      parameterView.setUint32(16, width, true);
      parameterView.setUint32(20, height, true);
      parameterView.setUint32(24, maxIterations, true);
      parameterView.setFloat32(28, escapeRadius * escapeRadius, true);
      parameterView.setUint32(32, FRACTAL_IDS[request.fractalId], true);
      parameterView.setFloat32(36, fractalParameters.juliaRe, true);
      parameterView.setFloat32(40, fractalParameters.juliaIm, true);
      parameterView.setUint32(44, fractalParameters.multibrotDegree, true);
      parameterView.setFloat32(48, fractalParameters.newtonEpsilon, true);
      parameterView.setFloat32(52, fractalParameters.newtonSingularityThreshold, true);
      device.queue.writeBuffer(uniformBuffer, 0, parameters);

      const encoder = device.createCommandEncoder();
      const computePass = encoder.beginComputePass();
      computePass.setPipeline(pipeline);
      computePass.setBindGroup(0, bindGroup);
      computePass.dispatchWorkgroups(workgroupsX, workgroupsY);
      computePass.end();
      encoder.copyBufferToBuffer(outputBuffer, 0, readbackBuffer, 0, outputSize);
      device.queue.submit([encoder.finish()]);
      await readbackBuffer.mapAsync(GPU_BUFFER_USAGE.mapRead);
      readbackMapped = true;
      const mapped = readbackBuffer.getMappedRange(0, outputSize);
      const frame = decodeFrame(request.renderId, request.fractalId, width, height, mapped);
      if (this.#paletteEnabled) {
        const palette = await this.#runPalettePipeline(device, outputBuffer, width, height);
        paletteReadbackMapped = true;
        frame.data.color = palette;
      }
      callbacks.onProgress?.({
        renderId: request.renderId,
        completedPixels: pixelCount,
        totalPixels: pixelCount,
        progress: 1,
      });
      callbacks.onFrame?.(frame);
      return createRenderResult(request.renderId, 'completed', {
        duration: elapsed(startedAt),
        frame,
        metadata: {
          engine: 'webgpu',
          width,
          height,
          workgroupSize: WORKGROUP_SIZE,
          workgroupsX,
          workgroupsY,
        },
        stats: { completedPixels: pixelCount },
      });
    } catch (cause) {
      const error = cause instanceof EngineError
        ? cause
        : new EngineError(`Unable to render ${request.fractalId} with WebGPU.`, {
          code: 'WEBGPU_RENDER_FAILED',
          engineId: 'webgpu',
          renderId: request.renderId,
          cause,
        });
      callbacks.onError?.(error);
      return createRenderResult(request.renderId, 'failed', {
        duration: elapsed(startedAt),
        error,
      });
    } finally {
      if (readbackMapped) this.#fieldReadbackBuffer?.unmap?.();
      if (paletteReadbackMapped) this.#paletteReadbackBuffer?.unmap?.();
    }
  }

  async cancel(_renderId) {
    // The WebGPU engine submits a single command buffer and waits for its readback,
    // so there is no in-flight work to cancel. Report "not cancelled" instead of
    // throwing so the renderer can start a new frame while one is still finishing.
    return false;
  }

  setPalette(config, paletteManager = this.#paletteManager) {
    if (!paletteManager || typeof paletteManager.validateConfig !== 'function'
        || typeof paletteManager.colorize !== 'function' || typeof paletteManager.getPalette !== 'function') {
      throw new TypeError('A compatible palette manager is required.');
    }
    this.#paletteManager = paletteManager;
    this.#paletteConfig = paletteManager.validateConfig(config);
    this.#paletteEnabled = true;
    this.#paletteResourcesReady = false;
    if (this.#initialized && !this.#disposed) {
      this.#updatePaletteResources(this.#deviceManager.getDevice());
    }
    return this;
  }

  async dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#initialized = false;
    this.#available = false;
    this.#disposeResources();
    await this.#deviceManager?.dispose();
  }

  async #getPipeline(device) {
    if (this.#pipeline) return this.#pipeline;
    if (typeof device.createShaderModule !== 'function') {
      throw new EngineError('The WebGPU device cannot create shader modules.', {
        code: 'INVALID_DEVICE',
        engineId: 'webgpu',
      });
    }
    const shaderModule = device.createShaderModule({ code: fractalCompute });
    const descriptor = {
      layout: 'auto',
      compute: { module: shaderModule, entryPoint: 'main' },
    };
    this.#pipeline = typeof device.createComputePipelineAsync === 'function'
      ? await device.createComputePipelineAsync(descriptor)
      : device.createComputePipeline(descriptor);
    if (!this.#pipeline || typeof this.#pipeline.getBindGroupLayout !== 'function') {
      throw new EngineError('The WebGPU compute pipeline is invalid.', {
        code: 'INVALID_COMPUTE_PIPELINE',
        engineId: 'webgpu',
      });
    }
    return this.#pipeline;
  }

  #getUniformBuffer(device) {
    if (!this.#uniformBuffer) {
      this.#uniformBuffer = device.createBuffer({
        size: UNIFORM_BUFFER_SIZE,
        usage: GPU_BUFFER_USAGE.uniform | GPU_BUFFER_USAGE.copyDst,
      });
    }
    return this.#uniformBuffer;
  }

  #getFieldBuffer(device, size) {
    if (!this.#fieldBuffer || this.#fieldBufferSize !== size) {
      this.#fieldBuffer?.destroy?.();
      this.#fieldBuffer = device.createBuffer({
        size,
        usage: GPU_BUFFER_USAGE.storage | GPU_BUFFER_USAGE.copySrc,
      });
      this.#fieldBufferSize = size;
    }
    return this.#fieldBuffer;
  }

  #getFieldReadbackBuffer(device, size) {
    if (!this.#fieldReadbackBuffer || this.#fieldReadbackBufferSize !== size) {
      this.#fieldReadbackBuffer?.destroy?.();
      this.#fieldReadbackBuffer = device.createBuffer({
        size,
        usage: GPU_BUFFER_USAGE.mapRead | GPU_BUFFER_USAGE.copyDst,
      });
      this.#fieldReadbackBufferSize = size;
    }
    return this.#fieldReadbackBuffer;
  }

  #updatePaletteResources(device) {
    if (!device || typeof device.createTexture !== 'function' || typeof device.createBuffer !== 'function') {
      throw new EngineError('The WebGPU device cannot create palette resources.', {
        code: 'INVALID_DEVICE',
        engineId: 'webgpu',
      });
    }
    if (!this.#paletteTexture) {
      this.#paletteTexture = device.createTexture({
        size: [PALETTE_SIZE, 1],
        format: 'rgba8unorm',
        usage: GPU_TEXTURE_USAGE.textureBinding | GPU_TEXTURE_USAGE.copyDst,
      });
    }
    if (!this.#paletteUniformBuffer) {
      this.#paletteUniformBuffer = device.createBuffer({
        size: PALETTE_UNIFORM_SIZE,
        usage: GPU_BUFFER_USAGE.uniform | GPU_BUFFER_USAGE.copyDst,
      });
    }
    const gradient = createPaletteGradient(this.#paletteManager, this.#paletteConfig);
    const special = createSpecialColors(this.#paletteManager, this.#paletteConfig);
    device.queue.writeTexture(
      { texture: this.#paletteTexture },
      gradient,
      { bytesPerRow: PALETTE_SIZE * 4, rowsPerImage: 1 },
      [PALETTE_SIZE, 1],
    );
    device.queue.writeBuffer(this.#paletteUniformBuffer, 0, special);
    this.#paletteResourcesReady = true;
  }

  async #runPalettePipeline(device, fieldBuffer, width, height) {
    if (!this.#paletteResourcesReady) this.#updatePaletteResources(device);
    const texture = this.#getFieldTexture(device, width, height);
    const copyPipeline = await this.#getTextureCopyPipeline(device);
    const palettePipeline = await this.#getPalettePipeline(device);
    const outputSize = width * height * 4;
    const outputBuffer = this.#getPaletteOutputBuffer(device, outputSize);
    const readbackBuffer = this.#getPaletteReadbackBuffer(device, outputSize);
    const copyBindGroup = device.createBindGroup({
      layout: copyPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: fieldBuffer } },
        { binding: 1, resource: texture.createView() },
      ],
    });
    const paletteBindGroup = device.createBindGroup({
      layout: palettePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: texture.createView() },
        { binding: 1, resource: this.#paletteTexture.createView() },
        { binding: 2, resource: { buffer: this.#paletteUniformBuffer } },
        { binding: 3, resource: { buffer: outputBuffer } },
      ],
    });
    const encoder = device.createCommandEncoder();
    const copyPass = encoder.beginComputePass();
    copyPass.setPipeline(copyPipeline);
    copyPass.setBindGroup(0, copyBindGroup);
    copyPass.dispatchWorkgroups(Math.ceil(width / WORKGROUP_SIZE), Math.ceil(height / WORKGROUP_SIZE));
    copyPass.end();
    const palettePass = encoder.beginComputePass();
    palettePass.setPipeline(palettePipeline);
    palettePass.setBindGroup(0, paletteBindGroup);
    palettePass.dispatchWorkgroups(Math.ceil(width / WORKGROUP_SIZE), Math.ceil(height / WORKGROUP_SIZE));
    palettePass.end();
    encoder.copyBufferToBuffer(outputBuffer, 0, readbackBuffer, 0, outputSize);
    device.queue.submit([encoder.finish()]);
    await readbackBuffer.mapAsync(GPU_BUFFER_USAGE.mapRead);
    const mapped = readbackBuffer.getMappedRange(0, outputSize);
    return new Uint8ClampedArray(mapped.slice(0));
  }

  #getFieldTexture(device, width, height) {
    if (!this.#fieldTexture || this.#fieldTextureWidth !== width || this.#fieldTextureHeight !== height) {
      this.#fieldTexture?.destroy?.();
      this.#fieldTexture = device.createTexture({
        size: [width, height],
        format: 'rgba32float',
        usage: GPU_TEXTURE_USAGE.textureBinding | GPU_TEXTURE_USAGE.storageBinding,
      });
      this.#fieldTextureWidth = width;
      this.#fieldTextureHeight = height;
    }
    return this.#fieldTexture;
  }

  #getPaletteOutputBuffer(device, size) {
    if (!this.#paletteOutputBuffer || this.#paletteOutputSize !== size) {
      this.#paletteOutputBuffer?.destroy?.();
      this.#paletteOutputBuffer = device.createBuffer({
        size,
        usage: GPU_BUFFER_USAGE.storage | GPU_BUFFER_USAGE.copySrc,
      });
      this.#paletteOutputSize = size;
    }
    return this.#paletteOutputBuffer;
  }

  #getPaletteReadbackBuffer(device, size) {
    if (!this.#paletteReadbackBuffer || this.#paletteReadbackBufferSize !== size) {
      this.#paletteReadbackBuffer?.destroy?.();
      this.#paletteReadbackBuffer = device.createBuffer({
        size,
        usage: GPU_BUFFER_USAGE.mapRead | GPU_BUFFER_USAGE.copyDst,
      });
      this.#paletteReadbackBufferSize = size;
    }
    return this.#paletteReadbackBuffer;
  }

  async #getTextureCopyPipeline(device) {
    if (this.#copyPipeline) return this.#copyPipeline;
    const shaderModule = device.createShaderModule({ code: fieldTextureCompute });
    const descriptor = {
      layout: 'auto',
      compute: { module: shaderModule, entryPoint: 'main' },
    };
    this.#copyPipeline = typeof device.createComputePipelineAsync === 'function'
      ? await device.createComputePipelineAsync(descriptor)
      : device.createComputePipeline(descriptor);
    return this.#copyPipeline;
  }

  async #getPalettePipeline(device) {
    if (this.#palettePipeline) return this.#palettePipeline;
    const shaderModule = device.createShaderModule({ code: paletteCompute });
    const descriptor = {
      layout: 'auto',
      compute: { module: shaderModule, entryPoint: 'main' },
    };
    this.#palettePipeline = typeof device.createComputePipelineAsync === 'function'
      ? await device.createComputePipelineAsync(descriptor)
      : device.createComputePipeline(descriptor);
    return this.#palettePipeline;
  }

  #disposeResources() {
    for (const resource of [
      this.#uniformBuffer,
      this.#fieldBuffer,
      this.#fieldReadbackBuffer,
      this.#fieldTexture,
      this.#paletteTexture,
      this.#paletteUniformBuffer,
      this.#paletteOutputBuffer,
      this.#paletteReadbackBuffer,
    ]) resource?.destroy?.();
    this.#uniformBuffer = undefined;
    this.#fieldBuffer = undefined;
    this.#fieldBufferSize = 0;
    this.#fieldReadbackBuffer = undefined;
    this.#fieldReadbackBufferSize = 0;
    this.#fieldTexture = undefined;
    this.#paletteTexture = undefined;
    this.#paletteUniformBuffer = undefined;
    this.#paletteOutputBuffer = undefined;
    this.#paletteReadbackBuffer = undefined;
    this.#paletteReadbackBufferSize = 0;
    this.#palettePipeline = undefined;
    this.#copyPipeline = undefined;
    this.#pipeline = undefined;
    this.#paletteResourcesReady = false;
  }

  #onDeviceLost = () => {
    this.#initialized = false;
    this.#available = false;
    this.#disposeResources();
  };
}

function createPaletteGradient(paletteManager, paletteConfig) {
  const iteration = new Uint32Array(PALETTE_SIZE);
  const smoothIteration = new Float32Array(PALETTE_SIZE);
  const status = new Uint8Array(PALETTE_SIZE);
  for (let index = 0; index < PALETTE_SIZE; index += 1) {
    smoothIteration[index] = index / (PALETTE_SIZE - 1) * 64;
  }
  return paletteManager.colorize({
    width: PALETTE_SIZE,
    height: 1,
    data: { iteration, smoothIteration, status },
  }, paletteConfig);
}

function createSpecialColors(paletteManager, paletteConfig) {
  const values = new Float32Array(PALETTE_UNIFORM_SIZE / 4);
  for (let status = 1; status <= 5; status += 1) {
    const color = paletteManager.colorize({
      width: 1,
      height: 1,
      data: {
        iteration: new Uint32Array([0]),
        smoothIteration: new Float32Array([0]),
        status: new Uint8Array([status]),
      },
    }, paletteConfig);
    const offset = (status - 1) * 4;
    values[offset] = color[0] / 255;
    values[offset + 1] = color[1] / 255;
    values[offset + 2] = color[2] / 255;
    values[offset + 3] = 1;
  }
  return values.buffer;
}

function decodeFrame(renderId, fractalId, width, height, buffer) {
  const count = width * height;
  const iteration = new Uint32Array(count);
  const smoothIteration = new Float32Array(count);
  const status = new Uint8Array(count);
  const rootIndex = new Uint8Array(count);
  const view = new DataView(buffer);
  for (let index = 0; index < count; index += 1) {
    const offset = index * PIXEL_BUFFER_STRIDE;
    iteration[index] = view.getUint32(offset, true);
    smoothIteration[index] = view.getFloat32(offset + 4, true);
    status[index] = view.getUint32(offset + 8, true);
    rootIndex[index] = view.getUint32(offset + 12, true);
  }
  const data = { iteration, smoothIteration, status };
  if (fractalId === 'newton') data.rootIndex = rootIndex;
  return {
    schema: RENDER_FRAME_SCHEMA,
    renderId,
    width,
    height,
    data,
  };
}

function validateFractalParameters(request) {
  const parameters = request.parameters;
  let juliaRe = -0.8;
  let juliaIm = 0.156;
  let multibrotDegree = 2;
  let newtonEpsilon = 1e-6;
  let newtonSingularityThreshold = 1e-20;
  if (request.fractalId === 'julia') {
    juliaRe = parameters.cRe ?? juliaRe;
    juliaIm = parameters.cIm ?? juliaIm;
    if (!Number.isFinite(juliaRe) || !Number.isFinite(juliaIm)) {
      throw new RangeError('Julia parameters cRe and cIm must be finite numbers.');
    }
  }
  if (request.fractalId === 'multibrot') {
    multibrotDegree = parameters.degree ?? multibrotDegree;
    if (!Number.isSafeInteger(multibrotDegree) || multibrotDegree < 2 || multibrotDegree > 6) {
      throw new RangeError('parameters.degree must be an integer from 2 to 6.');
    }
  }
  if (request.fractalId === 'newton') {
    newtonEpsilon = parameters.epsilon ?? newtonEpsilon;
    newtonSingularityThreshold = parameters.singularityThreshold ?? newtonSingularityThreshold;
    if (!Number.isFinite(newtonEpsilon) || newtonEpsilon <= 0
        || !Number.isFinite(newtonSingularityThreshold) || newtonSingularityThreshold <= 0
        || !Number.isFinite(newtonEpsilon * newtonEpsilon) || newtonEpsilon * newtonEpsilon === 0) {
      throw new RangeError('Newton parameters epsilon and singularityThreshold must be finite numbers greater than 0.');
    }
  }
  return { juliaRe, juliaIm, multibrotDegree, newtonEpsilon, newtonSingularityThreshold };
}

function elapsed(startedAt) {
  return Math.max(0, (globalThis.performance?.now?.() ?? Date.now()) - startedAt);
}

function readLimits(limits) {
  const maxTextureDimension2D = requiredLimit(limits, 'maxTextureDimension2D');
  const maxBufferSize = requiredLimit(limits, 'maxBufferSize');
  const maxStorageBufferBindingSize = requiredLimit(limits, 'maxStorageBufferBindingSize');
  const maxComputeWorkgroupsPerDimension = requiredLimit(limits, 'maxComputeWorkgroupsPerDimension');
  const maxComputeInvocationsPerWorkgroup = requiredLimit(limits, 'maxComputeInvocationsPerWorkgroup');
  const maxPixels = Math.min(DEFAULT_MAX_PIXELS, maxTextureDimension2D ** 2);
  return {
    maxWidth: maxTextureDimension2D,
    maxHeight: maxTextureDimension2D,
    maxPixels,
    maxIterations: DEFAULT_MAX_ITERATIONS,
    maxBufferSize,
    maxStorageBufferBindingSize,
    maxComputeWorkgroupsPerDimension,
    maxComputeInvocationsPerWorkgroup,
  };
}

function requiredLimit(limits, name) {
  const value = limits[name];
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new EngineError(`WebGPU device limit "${name}" is invalid.`, {
      code: 'INVALID_DEVICE_LIMITS',
      engineId: 'webgpu',
    });
  }
  return value;
}
