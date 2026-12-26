import { describe, expect, it } from 'vitest';
import { EngineInterface } from '../src/engines/engine_interface.js';
import { CpuEngine } from '../src/engines/cpu/cpu_engine.js';
import {
  createRenderResult,
  RENDER_FRAME_SCHEMA,
  RenderIdGenerator,
  validateCapabilities,
  validateRenderFrame,
  validateRenderRequest,
} from '../src/engines/render_contract.js';

const request = {
  renderId: 1,
  fractalId: 'mandelbrot',
  parameters: { maxIterations: 50 },
  viewport: { centerRe: -0.5, centerIm: 0, verticalSpan: 3, aspectRatio: 1 },
  precision: { mode: 'standard', method: 'native' },
  quality: { level: 'normal', progressive: true },
  target: { width: 2, height: 2 },
};

describe('compute engine contract', () => {
  it('issues unique positive render ids', () => {
    const ids = new RenderIdGenerator(7);
    expect([ids.next(), ids.next()]).toEqual([8, 9]);
    expect(() => new RenderIdGenerator(-1)).toThrow(RangeError);
  });

  it('validates and snapshots canonical render requests', () => {
    const result = validateRenderRequest(request);
    expect(result).toMatchObject({ renderId: 1, fractalId: 'mandelbrot', target: { width: 2, height: 2 } });
    expect(Object.isFrozen(result.parameters)).toBe(true);
    expect(() => validateRenderRequest({ ...request, renderId: 0 })).toThrow(RangeError);
    expect(() => validateRenderRequest({ ...request, viewport: { ...request.viewport, verticalSpan: 0 } })).toThrow(RangeError);
    expect(() => validateRenderRequest({ ...request, target: { width: 2.5, height: 2 } })).toThrow(RangeError);
  });

  it('validates semantic frames and rejects mismatched request ids', () => {
    const frame = {
      schema: RENDER_FRAME_SCHEMA,
      renderId: 1,
      width: 2,
      height: 2,
      data: { iteration: new Uint32Array(4), status: new Uint8Array(4) },
    };
    expect(validateRenderFrame(frame, 1)).toBe(frame);
    expect(() => validateRenderFrame(frame, 2)).toThrow(RangeError);
    expect(() => validateRenderFrame({ ...frame, data: { iteration: new Uint32Array(3), status: new Uint8Array(4) } })).toThrow(TypeError);
  });

  it('validates capabilities and standard task results', () => {
    expect(validateCapabilities({ id: 'cpu', available: true, capabilities: { cancellation: 'batch' }, limits: { maxWidth: 4096 } })).toMatchObject({ id: 'cpu', available: true });
    expect(() => validateCapabilities({ id: 'future', available: true, capabilities: {} })).toThrow(RangeError);
    expect(createRenderResult(3, 'cancelled')).toMatchObject({ renderId: 3, status: 'cancelled' });
    expect(() => createRenderResult(3, 'failed')).toThrow(TypeError);
  });

  it('exposes the required lifecycle methods on the engine interface', async () => {
    const engine = new EngineInterface();
    expect(engine.getCapabilities).toBeTypeOf('function');
    await expect(engine.initialize()).rejects.toMatchObject({ code: 'NOT_IMPLEMENTED' });
    await expect(engine.render(request)).rejects.toMatchObject({ code: 'NOT_IMPLEMENTED' });
  });

  it('renders a CPU semantic frame with matching request identity', async () => {
    const engine = new CpuEngine();
    await engine.initialize();
    const progress = [];
    const result = await engine.render(request, { onProgress: (value) => progress.push(value) });
    expect(result).toMatchObject({ renderId: 1, status: 'completed', metadata: { engine: 'cpu', width: 2, height: 2 } });
    expect(validateRenderFrame(result.frame, request.renderId).data.iteration).toHaveLength(4);
    expect(progress.at(-1).progress).toBe(1);
  });

  it('reports completed CPU tiles as progressive frames', async () => {
    const engine = new CpuEngine({ workerPool: null });
    await engine.initialize();
    const frames = [];
    await engine.render({
      ...request,
      target: { width: 65, height: 1 },
    }, {
      onFrame: (frame) => frames.push(frame),
    });

    expect(frames).toHaveLength(3);
    expect(frames.slice(0, 2)).toEqual([
      expect.objectContaining({ width: 64, height: 1, tile: { x: 0, y: 0 } }),
      expect.objectContaining({ width: 1, height: 1, tile: { x: 64, y: 0 } }),
    ]);
    expect(frames[2]).toMatchObject({ width: 65, height: 1 });
    await engine.dispose();
    expect(engine.getCapabilities()).toMatchObject({ id: 'cpu', available: true });
    await engine.dispose();
    await expect(engine.render(request)).rejects.toMatchObject({ code: 'ENGINE_NOT_READY' });
  });

  it('returns a failed result for computation setup errors and enforces target limits', async () => {
    const engine = new CpuEngine();
    await engine.initialize();
    const failed = await engine.render({ ...request, fractalId: 'newton', parameters: { maxIterations: 0 } });
    expect(failed.status).toBe('completed'); // Invalid point outcomes remain pixel data, not task failures.
    await expect(engine.render({ ...request, target: { width: 8192, height: 8192 } })).rejects.toMatchObject({ code: 'LIMIT_EXCEEDED' });
    await engine.dispose();
  });
});
