import { describe, expect, it, vi } from 'vitest';
import {
  createExportRenderRequest,
  estimateExportResources,
  ExportManager,
} from '../src/features/export/export_manager.js';
import { RENDER_FRAME_SCHEMA } from '../src/engines/render_contract.js';

const config = {
  fractal: {
    fractalId: 'mandelbrot',
    maxIterations: 500,
    escapeRadius: 2,
    parameters: {},
  },
  viewport: {
    centerRe: -0.5,
    centerIm: 0,
    verticalSpan: 3,
  },
  precision: { mode: 'standard' },
  palette: { name: 'classic' },
};

function createFrame(renderId, width = 2, height = 1) {
  return {
    schema: RENDER_FRAME_SCHEMA,
    renderId,
    width,
    height,
    data: {
      iteration: new Uint32Array(width * height),
      smoothIteration: new Float32Array(width * height),
      status: new Uint8Array(width * height),
    },
  };
}

describe('ExportManager', () => {
  it('estimates resources for a tiled export', () => {
    expect(estimateExportResources({ width: 5, height: 3, tileSize: 2 })).toMatchObject({
      pixels: 15,
      tilePixels: 4,
      tileCount: 6,
      peakBytes: 15 * 4 + 4 * 9 + 4 * 4,
    });
  });

  it('creates a separate render request with the selected resolution and quality', () => {
    const request = createExportRenderRequest({
      renderId: 7,
      config,
      resolution: '1920x1080',
      quality: 'normal',
    });

    expect(request).toMatchObject({
      renderId: 7,
      fractalId: 'mandelbrot',
      quality: { level: 'normal', progressive: false },
      target: { width: 1920, height: 1080 },
      viewport: { aspectRatio: 1920 / 1080 },
    });
  });

  it('renders, encodes PNG, and downloads the result', async () => {
    const frame = createFrame(10);
    const engine = {
      render: vi.fn(async (request, callbacks) => {
        callbacks.onProgress({ renderId: request.renderId, progress: 0.5 });
        callbacks.onFrame(frame);
        return { renderId: request.renderId, status: 'completed', frame };
      }),
      cancel: vi.fn(async () => {}),
    };
    const context = {
      createImageData: vi.fn((width, height) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context),
      toBlob: vi.fn((callback) => callback(new Blob(['png'], { type: 'image/png' }))),
    };
    const download = vi.fn();
    const manager = new ExportManager({
      engine,
      renderIdGenerator: { next: () => 10 },
      canvasFactory: () => canvas,
      download,
    });
    const onProgress = vi.fn();

    const result = await manager.export({
      config,
      resolution: { width: 2, height: 1 },
      quality: 'high',
      filename: 'test.png',
      onProgress,
    });

    expect(engine.render.mock.calls[0][0]).toMatchObject({
      renderId: 10,
      quality: { level: 'high', progressive: false },
      target: { width: 2, height: 1 },
    });
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ progress: 0.5 }));
    expect(context.putImageData).toHaveBeenCalledOnce();
    expect(download).toHaveBeenCalledWith(expect.any(Blob), 'test.png');
    expect(result).toMatchObject({ renderId: 10, status: 'completed', filename: 'test.png' });
  });

  it('cancels an active export through the engine', async () => {
    let resolveRender;
    const engine = {
      render: vi.fn(() => new Promise((resolve) => {
        resolveRender = resolve;
      })),
      cancel: vi.fn(async () => {}),
    };
    const manager = new ExportManager({
      engine,
      renderIdGenerator: { next: () => 11 },
      canvasFactory: () => ({ getContext: vi.fn() }),
      download: vi.fn(),
    });
    const pending = manager.export({ config, resolution: '2x1' });

    await manager.cancel();
    resolveRender({ renderId: 11, status: 'cancelled' });

    await expect(pending).resolves.toMatchObject({ renderId: 11, status: 'cancelled' });
    expect(engine.cancel).toHaveBeenCalledWith(11);
  });

  it('renders and assembles a large export in tiles', async () => {
    const engine = {
      render: vi.fn(async (request, callbacks) => {
        const frame = createFrame(request.renderId, request.target.width, request.target.height);
        callbacks.onProgress({ renderId: request.renderId, completedPixels: frame.width * frame.height, totalPixels: frame.width * frame.height, progress: 1 });
        callbacks.onFrame(frame);
        return { renderId: request.renderId, status: 'completed', frame };
      }),
      cancel: vi.fn(async () => {}),
    };
    const context = {
      createImageData: vi.fn((width, height) => ({ data: new Uint8ClampedArray(width * height * 4) })),
      putImageData: vi.fn(),
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context),
      toBlob: vi.fn((callback) => callback(new Blob(['png'], { type: 'image/png' }))),
    };
    const manager = new ExportManager({
      engine,
      renderIdGenerator: { next: () => 12 },
      canvasFactory: () => canvas,
      download: vi.fn(),
      tileSize: 2,
    });
    const onProgress = vi.fn();

    await manager.export({
      config,
      resolution: { width: 4, height: 3 },
      onProgress,
    });

    expect(engine.render).toHaveBeenCalledTimes(4);
    expect(engine.render.mock.calls.map(([request]) => request.target)).toEqual([
      { width: 2, height: 2 },
      { width: 2, height: 2 },
      { width: 2, height: 1 },
      { width: 2, height: 1 },
    ]);
    expect(context.putImageData.mock.calls.map(([, x, y]) => [x, y])).toEqual([[0, 0], [2, 0], [0, 2], [2, 2]]);
    expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ progress: 1 }));
  });

  it('rejects exports whose resource estimate exceeds the memory limit', async () => {
    const manager = new ExportManager({
      engine: { render: vi.fn(), cancel: vi.fn() },
      renderIdGenerator: { next: () => 13 },
      maxMemoryBytes: 1,
    });

    await expect(manager.export({ config, resolution: '2x1' })).rejects.toThrow(/memory limit/);
  });

  it('rejects exports whose dimensions exceed the configured limit', async () => {
    const manager = new ExportManager({
      engine: { render: vi.fn(), cancel: vi.fn() },
      renderIdGenerator: { next: () => 14 },
      maxWidth: 1,
    });

    await expect(manager.export({ config, resolution: '2x1' })).rejects.toThrow(/dimensions/);
  });
});
