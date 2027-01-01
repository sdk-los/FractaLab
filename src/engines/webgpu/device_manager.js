import { EngineError } from '../engine_interface.js';

const GPU_LIMIT_NAMES = Object.freeze([
  'maxTextureDimension1D',
  'maxTextureDimension2D',
  'maxTextureDimension3D',
  'maxTextureArrayLayers',
  'maxBindGroups',
  'maxBindGroupsPlusVertexBuffers',
  'maxBindingsPerBindGroup',
  'maxDynamicUniformBuffersPerPipelineLayout',
  'maxDynamicStorageBuffersPerPipelineLayout',
  'maxSampledTexturesPerShaderStage',
  'maxSamplersPerShaderStage',
  'maxStorageBuffersPerShaderStage',
  'maxStorageTexturesPerShaderStage',
  'maxUniformBuffersPerShaderStage',
  'maxUniformBufferBindingSize',
  'maxStorageBufferBindingSize',
  'minUniformBufferOffsetAlignment',
  'minStorageBufferOffsetAlignment',
  'maxVertexBuffers',
  'maxBufferSize',
  'maxVertexAttributes',
  'maxVertexBufferArrayStride',
  'maxInterStageShaderVariables',
  'maxColorAttachments',
  'maxColorAttachmentBytesPerSample',
  'maxComputeWorkgroupStorageSize',
  'maxComputeInvocationsPerWorkgroup',
  'maxComputeWorkgroupSizeX',
  'maxComputeWorkgroupSizeY',
  'maxComputeWorkgroupSizeZ',
  'maxComputeWorkgroupsPerDimension',
]);

/** Owns WebGPU adapter/device acquisition and device-loss handling. */
export class WebGPUDeviceManager {
  #gpu;
  #adapter;
  #device;
  #initialized = false;
  #disposed = false;
  #lost = false;
  #onError;
  #onDeviceLost;

  constructor(gpu, { onError, onDeviceLost } = {}) {
    if (!gpu || typeof gpu.requestAdapter !== 'function') {
      throw new TypeError('A WebGPU API with requestAdapter() is required.');
    }
    if (onError !== undefined && typeof onError !== 'function') throw new TypeError('onError must be a function.');
    if (onDeviceLost !== undefined && typeof onDeviceLost !== 'function') {
      throw new TypeError('onDeviceLost must be a function.');
    }
    this.#gpu = gpu;
    this.#onError = onError;
    this.#onDeviceLost = onDeviceLost;
  }

  async initialize(options = {}) {
    if (this.#disposed) {
      throw new EngineError('Cannot initialize a disposed WebGPU device manager.', {
        code: 'ENGINE_DISPOSED',
        engineId: 'webgpu',
      });
    }
    if (this.#initialized) return this;

    let adapter;
    try {
      adapter = await this.#gpu.requestAdapter(options);
    } catch (cause) {
      throw new EngineError('Unable to request a WebGPU adapter.', {
        code: 'ADAPTER_REQUEST_FAILED',
        engineId: 'webgpu',
        cause,
      });
    }
    if (!adapter || typeof adapter.requestDevice !== 'function') {
      throw new EngineError('No suitable WebGPU adapter is available.', {
        code: 'ADAPTER_UNAVAILABLE',
        engineId: 'webgpu',
      });
    }

    let device;
    try {
      device = await adapter.requestDevice();
    } catch (cause) {
      throw new EngineError('Unable to request a WebGPU device.', {
        code: 'DEVICE_REQUEST_FAILED',
        engineId: 'webgpu',
        cause,
      });
    }
    if (!device || !device.limits || typeof device.limits !== 'object') {
      throw new EngineError('The WebGPU device is invalid.', {
        code: 'INVALID_DEVICE',
        engineId: 'webgpu',
      });
    }

    this.#adapter = adapter;
    this.#device = device;
    if (typeof device.addEventListener === 'function') {
      device.addEventListener('uncapturederror', (event) => {
        console.error('[FractaLab:engine] WebGPU uncaptured error:', event.error);
      });
    } else {
      device.onuncapturederror = (event) => {
        console.error('[FractaLab:engine] WebGPU uncaptured error:', event.error);
      };
    }
    this.#attachDeviceLoss(device);
    this.#initialized = true;
    return this;
  }

  getAdapter() {
    return this.#adapter;
  }

  getDevice() {
    return this.#device;
  }

  getLimits() {
    if (!this.#device?.limits) return {};
    const limits = {};
    for (const name of GPU_LIMIT_NAMES) {
      const value = this.#device.limits[name];
      if (value !== undefined) limits[name] = value;
    }
    return limits;
  }

  isAvailable() {
    return this.#initialized && !this.#lost && !this.#disposed;
  }

  isLost() {
    return this.#lost;
  }

  async dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#initialized = false;
    try {
      this.#device?.destroy?.();
    } catch (cause) {
      throw new EngineError('Unable to dispose the WebGPU device.', {
        code: 'WEBGPU_DISPOSE_FAILED',
        engineId: 'webgpu',
        cause,
      });
    } finally {
      this.#device = undefined;
      this.#adapter = undefined;
    }
  }

  #attachDeviceLoss(device) {
    if (!device.lost || typeof device.lost.then !== 'function') {
      throw new EngineError('The WebGPU device does not expose a loss promise.', {
        code: 'INVALID_DEVICE',
        engineId: 'webgpu',
      });
    }
    void device.lost.then((info) => {
      if (this.#disposed) return;
      this.#lost = true;
      this.#initialized = false;
      const error = new EngineError(
        info?.reason ? `WebGPU device lost: ${info.reason}` : 'WebGPU device lost.',
        { code: 'DEVICE_LOST', engineId: 'webgpu' },
      );
      this.#onDeviceLost?.(error);
      this.#onError?.(error);
    }, (cause) => {
      if (this.#disposed) return;
      this.#lost = true;
      this.#initialized = false;
      const error = new EngineError('Unable to observe WebGPU device loss.', {
        code: 'DEVICE_LOST',
        engineId: 'webgpu',
        cause,
      });
      this.#onDeviceLost?.(error);
      this.#onError?.(error);
    });
  }
}
