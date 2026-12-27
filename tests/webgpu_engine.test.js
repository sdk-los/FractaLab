import { describe, expect, it } from 'vitest';
import { WebGPUEngine } from '../src/engines/webgpu/webgpu_engine.js';
import { burningShip } from '../src/fractals/burning_ship.js';
import { julia } from '../src/fractals/julia.js';
import { mandelbrot } from '../src/fractals/mandelbrot.js';
import { multibrot } from '../src/fractals/multibrot.js';
import { newton } from '../src/fractals/newton.js';
import { tricorn } from '../src/fractals/tricorn.js';
import { normalizedToComplex } from '../src/math/coordinates.js';

const limits = {
  maxTextureDimension2D: 8192,
  maxBufferSize: 256 * 1024 * 1024,
  maxStorageBufferBindingSize: 128 * 1024 * 1024,
  maxComputeWorkgroupsPerDimension: 65_535,
  maxComputeInvocationsPerWorkgroup: 256,
};

const STATUS_CODES = Object.freeze({
  escaped: 0,
  bounded: 1,
  converged: 2,
  not_converged: 3,
  singular: 4,
  invalid: 5,
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function fakeGpu({ adapterError, deviceError, deviceLost } = {}) {
  const device = {
    limits,
    lost: deviceLost?.promise ?? Promise.resolve({ reason: 'destroyed' }),
    destroyCalls: 0,
    destroy() {
      this.destroyCalls += 1;
    },
  };
  const adapter = {
    async requestDevice() {
      if (deviceError) throw deviceError;
      return device;
    },
  };
  return {
    device,
    gpu: {
      async requestAdapter() {
        if (adapterError) throw adapterError;
        return adapter;
      },
    },
  };
}

function fakeComputeGpu(width, height, maxIterations, escapeRadius, {
  palette = false,
  fractalId = 'mandelbrot',
  parameters = {},
} = {}) {
  const outputSize = width * height * 16;
  const mapped = new ArrayBuffer(outputSize);
  const view = new DataView(mapped);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const point = normalizedToComplex(
        (x + 0.5) / height - width / (2 * height),
        height / 2 / height - (y + 0.5) / height,
        { centerRe: 0, centerIm: 0, verticalSpan: 4, aspectRatio: 1 },
      );
      const result = evaluateFractal(fractalId, point.re, point.im, maxIterations, escapeRadius, parameters);
      const offset = (y * width + x) * 16;
      view.setUint32(offset, result.iteration, true);
      view.setFloat32(offset + 4, result.smoothIteration ?? Number.NaN, true);
      view.setUint32(offset + 8, STATUS_CODES[result.status] ?? STATUS_CODES.invalid, true);
      view.setUint32(offset + 12, result.root ?? 255, true);
    }

  }

  const paletteMapped = new ArrayBuffer(width * height * 4);
  const calls = {
    shader: null,
    pipeline: null,
    pipelines: [],
    bindGroup: null,
    bindGroups: [],
    dispatch: null,
    textures: [],
    buffers: [],
    textureWrites: [],
  };
  const device = {
    limits,
    lost: Promise.resolve({ reason: 'destroyed' }),
    queue: {
      writeBuffer() {},
      submit() {},
      writeTexture(_destination, data) {
        calls.textureWrites.push(data);
      },
    },
    createShaderModule(descriptor) {
      calls.shader = descriptor;
      return { descriptor };
    },
    async createComputePipelineAsync(descriptor) {
      calls.pipeline = descriptor;
      calls.pipelines.push(descriptor);
      return {
        getBindGroupLayout() {
          return { bindGroupLayout: true };
        },
      };
    },
    createBindGroup(descriptor) {
      calls.bindGroup = descriptor;
      calls.bindGroups.push(descriptor);
      return { bindGroup: true };
    },
    createBuffer(descriptor) {
      const buffer = {
        descriptor,
        destroyCalls: 0,
        destroy() {
          this.destroyCalls += 1;
        },
      };
      calls.buffers.push(buffer);
      if (descriptor.usage === 33) {
        buffer.mapAsync = async () => {};
        buffer.getMappedRange = () => descriptor.size === outputSize ? mapped : paletteMapped;
        buffer.unmap = () => {};
      }
      return buffer;
    },
    createTexture(descriptor) {
      const texture = {
        descriptor,
        createView() {
          return { texture };
        },
        destroy() {},
      };
      calls.textures.push(texture);
      return texture;
    },
    createCommandEncoder() {
      return {
        beginComputePass() {
          return {
            setPipeline() {},
            setBindGroup() {},
            dispatchWorkgroups(x, y) {
              calls.dispatch = [x, y];
            },
            end() {},
          };
        },
        copyBufferToBuffer() {},
        finish() {
          return {};
        },
      };
    },
  };
  const gpu = {
    async requestAdapter() {
      return {
        async requestDevice() {
          return device;
        },
      };
    },
  };
  if (!palette) {
    delete device.createTexture;
  }
  return { gpu, calls };
}

function evaluateFractal(fractalId, re, im, maxIterations, escapeRadius, parameters) {
  switch (fractalId) {
    case 'julia':
      return julia(re, im, parameters.cRe ?? -0.8, parameters.cIm ?? 0.156, maxIterations, escapeRadius);
    case 'burning-ship':
      return burningShip(re, im, maxIterations, escapeRadius);
    case 'tricorn':
      return tricorn(re, im, maxIterations, escapeRadius);
    case 'multibrot':
      return multibrot(re, im, maxIterations, parameters.degree ?? 2);
    case 'newton':
      return newton(re, im, maxIterations, parameters.epsilon, parameters.singularityThreshold);
    default:
      return mandelbrot(re, im, maxIterations, escapeRadius);
  }
}

describe('WebGPU engine initialization', () => {
  it('acquires a device and reports validated GPU limits', async () => {
    const { gpu, device } = fakeGpu();
    const engine = new WebGPUEngine({ gpu });

    await engine.initialize();

    expect(engine.getCapabilities()).toMatchObject({
      id: 'webgpu',
      available: true,
      limits: {
        maxWidth: 8192,
        maxHeight: 8192,
        maxPixels: 16_777_216,
        maxIterations: 10_000,
        maxBufferSize: limits.maxBufferSize,
        maxStorageBufferBindingSize: limits.maxStorageBufferBindingSize,
      },
    });

    expect(await engine.initialize()).toBe(engine);
    await engine.dispose();
    expect(device.destroyCalls).toBe(1);
  });

  it('reports unavailable, adapter and device acquisition errors', async () => {
    await expect(new WebGPUEngine({ navigator: {} }).initialize()).rejects.toMatchObject({
      code: 'WEBGPU_UNAVAILABLE',
    });

    const noAdapter = {
      async requestAdapter() {
        return null;
      },
    };
    await expect(new WebGPUEngine({ gpu: noAdapter }).initialize()).rejects.toMatchObject({
      code: 'ADAPTER_UNAVAILABLE',
    });

    const adapterFailure = fakeGpu({ adapterError: new Error('adapter failed') });
    await expect(new WebGPUEngine({ gpu: adapterFailure.gpu }).initialize()).rejects.toMatchObject({
      code: 'ADAPTER_REQUEST_FAILED',
    });

    const deviceFailure = fakeGpu({ deviceError: new Error('device failed') });
    await expect(new WebGPUEngine({ gpu: deviceFailure.gpu }).initialize()).rejects.toMatchObject({
      code: 'DEVICE_REQUEST_FAILED',
    });
  });

  describe('WebGPU Mandelbrot compute', () => {
    it('creates a compute pipeline and returns a CPU-compatible field frame', async () => {
      const width = 2;
      const height = 2;
      const maxIterations = 20;
      const escapeRadius = 2;
      const { gpu, calls } = fakeComputeGpu(width, height, maxIterations, escapeRadius);
      const engine = new WebGPUEngine({ gpu });
      await engine.initialize();

      const result = await engine.render({
        renderId: 7,
        fractalId: 'mandelbrot',
        parameters: { maxIterations, escapeRadius },
        viewport: { centerRe: 0, centerIm: 0, verticalSpan: 4, aspectRatio: 1 },
        precision: { mode: 'standard' },
        quality: { level: 'normal', progressive: false },
        target: { width, height },
      });

      expect(result.status).toBe('completed');
      expect(calls.shader.code).toContain('@compute');
      expect(calls.pipeline.compute.entryPoint).toBe('main');
      expect(calls.bindGroup.entries).toHaveLength(2);
      expect(calls.dispatch).toEqual([1, 1]);
      expect(result.frame.data.iteration).toEqual(Uint32Array.from([3, 2, 3, 2]));
      expect(result.frame.data.status).toEqual(Uint8Array.from([0, 0, 0, 0]));
    });

    it.each([
      ['julia', { cRe: -0.8, cIm: 0.156 }],
      ['burning-ship', {}],
      ['tricorn', {}],
      ['multibrot', { degree: 3 }],
      ['newton', { epsilon: 1e-6, singularityThreshold: 1e-20 }],
    ])('returns CPU-compatible fields for %s', async (fractalId, parameters) => {
      const width = 2;
      const height = 2;
      const maxIterations = 20;
      const escapeRadius = 2;
      const { gpu } = fakeComputeGpu(width, height, maxIterations, escapeRadius, {
        fractalId,
        parameters,
      });
      const engine = new WebGPUEngine({ gpu });
      await engine.initialize();

      const result = await engine.render({
        renderId: 10,
        fractalId,
        parameters: { maxIterations, escapeRadius, ...parameters },
        viewport: { centerRe: 0, centerIm: 0, verticalSpan: 4, aspectRatio: 1 },
        precision: { mode: 'standard' },
        quality: { level: 'normal', progressive: false },
        target: { width, height },
      });

      expect(result.status).toBe('completed');
      const expectedIteration = [];
      const expectedStatus = [];
      const expectedRootIndex = [];
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const point = normalizedToComplex(
            (x + 0.5) / height - width / (2 * height),
            height / 2 / height - (y + 0.5) / height,
            { centerRe: 0, centerIm: 0, verticalSpan: 4, aspectRatio: 1 },
          );
          const expected = evaluateFractal(fractalId, point.re, point.im, maxIterations, escapeRadius, parameters);
          expectedIteration.push(expected.iteration);
          expectedStatus.push(STATUS_CODES[expected.status] ?? STATUS_CODES.invalid);
          expectedRootIndex.push(expected.root ?? 255);
        }
      }
      expect(result.frame.data.iteration).toEqual(Uint32Array.from(expectedIteration));
      expect(result.frame.data.status).toEqual(Uint8Array.from(expectedStatus));
      if (fractalId === 'newton') {
        expect(result.frame.data.rootIndex).toEqual(Uint8Array.from(expectedRootIndex));
      } else {
        expect(result.frame.data.rootIndex).toBeUndefined();
      }
    });

    it('creates and reuses a GPU texture palette pipeline', async () => {
      const width = 2;
      const height = 2;
      const { gpu, calls } = fakeComputeGpu(width, height, 20, 2, { palette: true });
      const engine = new WebGPUEngine({ gpu });
      await engine.initialize();
      engine.setPalette({ name: 'classic' });

      const request = {
        renderId: 8,
        fractalId: 'mandelbrot',
        parameters: { maxIterations: 20, escapeRadius: 2 },
        viewport: { centerRe: 0, centerIm: 0, verticalSpan: 4, aspectRatio: 1 },
        precision: { mode: 'standard' },
        quality: { level: 'normal', progressive: false },
        target: { width, height },
      };
      const first = await engine.render(request);
      request.renderId = 9;
      const second = await engine.render(request);

      expect(first.status).toBe('completed');
      expect(second.status).toBe('completed');
      expect(first.frame.data.color).toHaveLength(width * height * 4);
      expect(calls.pipelines).toHaveLength(3);
      expect(calls.pipelines[1].compute.entryPoint).toBe('main');
      expect(calls.pipelines[2].compute.entryPoint).toBe('main');
      expect(calls.textures).toHaveLength(2);
      expect(calls.textureWrites).toHaveLength(1);
      expect(calls.buffers).toHaveLength(6);
    });
  });

  it('marks the engine unavailable and forwards device-loss errors', async () => {
    const deviceLost = deferred();
    const { gpu } = fakeGpu({ deviceLost });
    const errors = [];
    const engine = new WebGPUEngine({ gpu, onError: (error) => errors.push(error) });

    await engine.initialize();
    deviceLost.resolve({ reason: 'out of memory' });
    await deviceLost.promise;
    await Promise.resolve();

    expect(engine.getCapabilities().available).toBe(false);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ code: 'DEVICE_LOST', engineId: 'webgpu' });
  });

  it('rejects invalid GPU limits and disposed engines', async () => {
    const { gpu } = fakeGpu();
    gpu.requestAdapter = async () => ({
      requestDevice: async () => ({ limits: { ...limits, maxBufferSize: 0 }, lost: Promise.resolve({}) }),
    });
    await expect(new WebGPUEngine({ gpu }).initialize()).rejects.toMatchObject({
      code: 'INVALID_DEVICE_LIMITS',
    });

    const engine = new WebGPUEngine({ gpu: fakeGpu().gpu });
    await engine.dispose();
    await expect(engine.initialize()).rejects.toMatchObject({ code: 'ENGINE_DISPOSED' });
  });
});
