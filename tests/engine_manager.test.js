import { describe, expect, it, vi } from 'vitest';
import { EngineManager } from '../src/engines/engine_manager.js';
import { EngineError } from '../src/engines/render_contract.js';

function createEngine(id, available = true, precisionModes = ['standard']) {
  return {
    initialize: vi.fn(async () => {}),
    render: vi.fn(async (request) => ({ renderId: request.renderId, status: 'completed' })),
    cancel: vi.fn(async () => true),
    getCapabilities: vi.fn(() => ({
      id,
      available,
      capabilities: { cancellation: 'request', precisionModes },
      limits: {},
    })),
    dispose: vi.fn(async () => {}),
  };
}

describe('EngineManager', () => {
  it('registers built-in engines and exposes their ids', () => {
    const manager = new EngineManager();

    expect(manager.getRegisteredEngines()).toEqual(['cpu', 'webgl2', 'webgpu']);
  });

  it('detects capabilities and selects the CPU engine', async () => {
    const cpu = createEngine('cpu');
    const webgl = createEngine('webgl2', false);
    const webgpu = createEngine('webgpu', false);
    const manager = new EngineManager({
      registerBuiltIns: false,
      engines: { cpu, webgl2: webgl, webgpu },
    });

    await manager.initialize();

    expect(manager.getCurrentEngineId()).toBe('cpu');
    expect(manager.getCurrentEngine()).toBe(cpu);
    expect(manager.getAvailableEngines()).toEqual(['cpu']);
    expect(manager.getCapabilities('cpu').available).toBe(true);
  });

  it('selects Auto in WebGPU to WebGL2 to CPU priority', async () => {
    const cpu = createEngine('cpu');
    const webgl = createEngine('webgl2');
    const webgpu = createEngine('webgpu');
    const manager = new EngineManager({
      registerBuiltIns: false,
      engines: { cpu, webgl2: webgl, webgpu },
    });

    await manager.initialize();
    expect(manager.getCurrentEngineId()).toBe('webgpu');

    await manager.selectEngine('auto');
    expect(manager.getCurrentEngineId()).toBe('webgpu');

    webgpu.getCapabilities.mockReturnValue({
      id: 'webgpu',
      available: false,
      capabilities: { precisionModes: ['standard'] },
      limits: {},
    });
    await manager.detectCapabilities();
    await manager.selectEngine('auto');
    expect(manager.getCurrentEngineId()).toBe('webgl2');
  });

  it('checks required precision before selecting an engine', async () => {
    const cpu = createEngine('cpu', true, ['standard', 'high']);
    const webgpu = createEngine('webgpu', true, ['standard']);
    const manager = new EngineManager({
      registerBuiltIns: false,
      engines: { cpu, webgpu },
    });

    await manager.initialize();
    await manager.selectEngine('auto', { requiredPrecision: 'high' });

    expect(manager.getCurrentEngineId()).toBe('cpu');
    await expect(manager.selectEngine('webgpu', { precisionMode: 'high' }))
      .rejects.toMatchObject({ code: 'ENGINE_INCOMPATIBLE', engineId: 'webgpu' });
  });

  it('falls back from a lost GPU engine to the next available engine', async () => {
    const cpu = createEngine('cpu');
    const webgl = createEngine('webgl2');
    const webgpu = createEngine('webgpu');
    webgpu.render.mockRejectedValue(new EngineError('Device lost.', {
      code: 'DEVICE_LOST',
      engineId: 'webgpu',
    }));
    const manager = new EngineManager({
      registerBuiltIns: false,
      engines: { cpu, webgl2: webgl, webgpu },
    });
    await manager.initialize();

    const result = await manager.render({ renderId: 8 });

    expect(manager.getCurrentEngineId()).toBe('webgl2');
    expect(webgl.render).toHaveBeenCalledWith({ renderId: 8 }, {});
    expect(result).toEqual({ renderId: 8, status: 'completed' });
  });

  it('does not fall back after a manually selected engine fails', async () => {
    const cpu = createEngine('cpu');
    const webgpu = createEngine('webgpu');
    const failure = new EngineError('Device lost.', {
      code: 'DEVICE_LOST',
      engineId: 'webgpu',
    });
    webgpu.render.mockRejectedValue(failure);
    const manager = new EngineManager({
      registerBuiltIns: false,
      engines: { cpu, webgpu },
    });
    await manager.initialize();
    await manager.selectEngine('webgpu');

    await expect(manager.render({ renderId: 9 })).rejects.toBe(failure);

    expect(manager.getCurrentEngineId()).toBe('webgpu');
    expect(cpu.render).not.toHaveBeenCalled();
  });

  it('switches engines and proxies render and cancel', async () => {
    const cpu = createEngine('cpu');
    const webgpu = createEngine('webgpu');
    const manager = new EngineManager({
      registerBuiltIns: false,
      engines: { cpu, webgpu },
    });
    await manager.initialize();

    await manager.selectEngine('webgpu');
    const result = await manager.render({ renderId: 7 });
    await manager.cancel(7);

    expect(manager.getCurrentEngineId()).toBe('webgpu');
    expect(webgpu.render).toHaveBeenCalledWith({ renderId: 7 }, {});
    expect(webgpu.cancel).toHaveBeenCalledWith(7);
    expect(cpu.render).not.toHaveBeenCalled();
    expect(result).toEqual({ renderId: 7, status: 'completed' });
  });

  it('reports unavailable engines and disposes every instance', async () => {
    const cpu = createEngine('cpu');
    const webgl = createEngine('webgl2', false);
    const manager = new EngineManager({
      registerBuiltIns: false,
      engines: { cpu, webgl2: webgl },
    });
    await manager.initialize();

    await expect(manager.selectEngine('webgl2')).rejects.toMatchObject({
      code: 'ENGINE_UNAVAILABLE',
      engineId: 'webgl2',
    });
    await manager.dispose();

    expect(cpu.dispose).toHaveBeenCalledOnce();
    expect(webgl.dispose).toHaveBeenCalledOnce();
  });

  it('rejects invalid capabilities', async () => {
    const cpu = createEngine('cpu');
    cpu.getCapabilities.mockReturnValue({ id: 'cpu', available: 'yes', capabilities: {}, limits: {} });
    const manager = new EngineManager({
      registerBuiltIns: false,
      engines: { cpu },
    });

    await manager.detectCapabilities();

    expect(manager.getCapabilities('cpu').available).toBe(false);
  });
});
