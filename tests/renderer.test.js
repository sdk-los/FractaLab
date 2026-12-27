import { describe, expect, it, vi } from 'vitest';
import { Renderer } from '../src/rendering/renderer.js';
import { RENDER_FRAME_SCHEMA } from '../src/engines/render_contract.js';

function createCanvasManager(frame) {
  const context = {
    createImageData(width, height) {
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    putImageData: vi.fn(),
  };
  return {
    canvas: { width: frame.width, height: frame.height },
    context,
    initialize: vi.fn(),
    resize: vi.fn(() => ({ width: frame.width, height: frame.height })),
    dispose: vi.fn(),
  };
}

function createEngine(frame) {
  return {
    initialize: vi.fn(async () => {}),
    cancel: vi.fn(async () => true),
    dispose: vi.fn(async () => {}),
    setPalette: vi.fn(),
    render: vi.fn(async (request, callbacks) => {
      const currentFrame = { ...frame, renderId: request.renderId };
      callbacks.onFrame(currentFrame);
      return { renderId: request.renderId, status: 'completed', frame: currentFrame };
    }),
  };
}

describe('Renderer', () => {
  it('initializes, renders a frame, and draws it to the canvas', async () => {
    const frame = {
      schema: RENDER_FRAME_SCHEMA,
      renderId: 1,
      width: 2,
      height: 1,
      data: {
        iteration: new Uint32Array([10, 20]),
        smoothIteration: new Float32Array([10, 20]),
        status: new Uint8Array([0, 0]),
      },
    };
    const canvasManager = createCanvasManager(frame);
    const engine = createEngine(frame);
    const renderer = new Renderer({ engine, canvasManager });

    await renderer.initialize();
    const result = await renderer.render({
      renderId: 1,
      fractalId: 'mandelbrot',
      parameters: {},
      viewport: { centerRe: 0, centerIm: 0, verticalSpan: 2, aspectRatio: 2 },
      precision: { mode: 'standard' },
      quality: { level: 'high', progressive: true },
      target: { width: 2, height: 1 },
    });

    expect(result.status).toBe('completed');
    expect(canvasManager.context.putImageData).toHaveBeenCalledOnce();
  });

  it('cancels the previous render before starting another', async () => {
    const frame = {
      schema: RENDER_FRAME_SCHEMA,
      renderId: 1,
      width: 1,
      height: 1,
      data: {
        iteration: new Uint32Array([1]),
        smoothIteration: new Float32Array([1]),
        status: new Uint8Array([0]),
      },
    };
    const canvasManager = createCanvasManager(frame);
    const engine = createEngine(frame);
    let releaseFirst;
    engine.cancel.mockImplementation(async (renderId) => {
      if (renderId === 1) releaseFirst();
      return true;
    });
    engine.render.mockImplementation(async (request, callbacks) => {
      if (request.renderId === 1) {
        await new Promise((resolve) => {
          releaseFirst = resolve;
        });
        return { renderId: 1, status: 'cancelled' };
      }
      const currentFrame = { ...frame, renderId: request.renderId };
      callbacks.onFrame(currentFrame);
      return { renderId: request.renderId, status: 'completed', frame: currentFrame };
    });
    const renderer = new Renderer({ engine, canvasManager });
    await renderer.initialize();

    const first = renderer.render({ renderId: 1 });
    await Promise.resolve();
    await renderer.render({ renderId: 2 });
    await first;

    expect(engine.cancel).toHaveBeenCalledWith(1);
  });

  it('recolors a cached frame without rerunning the engine', async () => {
    const frame = {
      schema: RENDER_FRAME_SCHEMA,
      renderId: 1,
      width: 1,
      height: 1,
      data: {
        iteration: new Uint32Array([10]),
        smoothIteration: new Float32Array([10]),
        status: new Uint8Array([0]),
      },
    };
    const canvasManager = createCanvasManager(frame);
    const engine = createEngine(frame);
    const renderer = new Renderer({ engine, canvasManager });
    await renderer.initialize();
    await renderer.render({
      renderId: 1,
      fractalId: 'mandelbrot',
      parameters: {},
      viewport: { centerRe: 0, centerIm: 0, verticalSpan: 2, aspectRatio: 1 },
      precision: { mode: 'standard' },
      quality: { level: 'high', progressive: true },
      target: { width: 1, height: 1 },
    });

    renderer.setPalette({ name: 'fire', offset: 0, saturation: 1, brightness: 1, invert: false });

    expect(engine.render).toHaveBeenCalledOnce();
    expect(engine.setPalette).toHaveBeenCalledWith(
      { name: 'fire', offset: 0, saturation: 1, brightness: 1, invert: false },
      renderer.paletteManager,
    );
    expect(canvasManager.context.putImageData).toHaveBeenCalledTimes(2);
  });

  it('draws progressive tile frames at their canvas positions', async () => {
    const frame = {
      schema: RENDER_FRAME_SCHEMA,
      renderId: 1,
      width: 2,
      height: 1,
      data: {
        iteration: new Uint32Array([10, 20]),
        smoothIteration: new Float32Array([10, 20]),
        status: new Uint8Array([0, 0]),
      },
    };
    const canvasManager = createCanvasManager(frame);
    const engine = createEngine(frame);
    engine.render.mockImplementation(async (request, callbacks) => {
      callbacks.onFrame({
        ...frame,
        renderId: request.renderId,
        width: 1,
        height: 1,
        data: {
          iteration: new Uint32Array([10]),
          smoothIteration: new Float32Array([10]),
          status: new Uint8Array([0]),
        },
        tile: { x: 0, y: 0 },
      });
      callbacks.onFrame({
        ...frame,
        renderId: request.renderId,
        width: 1,
        height: 1,
        data: {
          iteration: new Uint32Array([20]),
          smoothIteration: new Float32Array([20]),
          status: new Uint8Array([0]),
        },
        tile: { x: 1, y: 0 },
      });
      callbacks.onFrame({ ...frame, renderId: request.renderId });
      return { renderId: request.renderId, status: 'completed', frame: { ...frame, renderId: request.renderId } };
    });
    const renderer = new Renderer({ engine, canvasManager });
    await renderer.initialize();

    await renderer.render({
      renderId: 1,
      fractalId: 'mandelbrot',
      parameters: {},
      viewport: { centerRe: 0, centerIm: 0, verticalSpan: 2, aspectRatio: 2 },
      precision: { mode: 'standard' },
      quality: { level: 'high', progressive: true },
      target: { width: 2, height: 1 },
    });

    expect(canvasManager.context.putImageData).toHaveBeenCalledTimes(3);
    expect(canvasManager.context.putImageData.mock.calls[1][1]).toBe(1);
    expect(canvasManager.context.putImageData.mock.calls[1][2]).toBe(0);
  });
});
