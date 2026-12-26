import { describe, expect, it, vi } from 'vitest';
import { ConfigManager } from '../src/core/config_manager.js';
import { StateManager } from '../src/core/state_manager.js';
import {
  PresetManager,
  PRESET_STORAGE_KEY,
} from '../src/features/presets/preset_manager.js';
import { LocalStorageAdapter } from '../src/storage/local_storage.js';
import { StorageManager } from '../src/storage/storage_manager.js';

function createStorage() {
  const values = new Map();
  return {
    getItem: vi.fn((key) => values.get(key) ?? null),
    setItem: vi.fn((key, value) => values.set(key, value)),
    removeItem: vi.fn((key) => values.delete(key)),
  };
}

function createManager(storage, state = new StateManager()) {
  const adapter = new LocalStorageAdapter({ storage, namespace: 'test' });
  const storageManager = new StorageManager({ adapter });
  const configManager = new ConfigManager({ stateManager: state });
  return {
    state,
    manager: new PresetManager({
      configManager,
      stateManager: state,
      storageManager,
      storageKey: PRESET_STORAGE_KEY,
    }),
  };
}

describe('PresetManager', () => {
  it('supports asynchronous storage adapters for presets', async () => {
    const values = new Map();
    const adapter = {
      isAsync: true,
      read: vi.fn(async (key) => values.get(key) ?? null),
      write: vi.fn(async (key, value) => values.set(key, value)),
      remove: vi.fn(async (key) => values.delete(key)),
    };
    const storageManager = new StorageManager({ adapter });
    const createManager = () => new PresetManager({
      configManager: new ConfigManager(),
      storageManager,
    });

    const first = createManager();
    await first.initialize();
    const preset = await first.createPreset('Async', {
      fractal: { fractalId: 'julia' },
    });

    const second = createManager();
    await second.initialize();
    expect(second.getPreset(preset.id)).toMatchObject({
      name: 'Async',
      config: { fractal: { fractalId: 'julia' } },
    });
  });

  it('provides standard presets and persists custom presets', () => {
    const storage = createStorage();
    const first = createManager(storage);
    first.manager.initialize();

    expect(first.manager.getBuiltInPresets().map((preset) => preset.id))
      .toContain('mandelbrot-classic');
    const created = first.manager.createPreset('Моя область', {
      fractal: { fractalId: 'julia', maxIterations: 900 },
      viewport: { centerRe: -0.75, centerIm: 0.125, verticalSpan: 0.01 },
      palette: { name: 'fire' },
    });

    const second = createManager(storage);
    second.manager.initialize();

    expect(second.manager.getPreset(created.id)).toMatchObject({
      name: 'Моя область',
      config: {
        fractal: { fractalId: 'julia', maxIterations: 900 },
        viewport: { centerRe: -0.75, centerIm: 0.125, verticalSpan: 0.01 },
      },
    });
  });

  it('restores the last configuration and saves subsequent state changes', () => {
    const storage = createStorage();
    const first = createManager(storage);
    first.manager.initialize();
    first.state.update({
      viewport: { centerRe: -0.743643887037151, centerIm: 0.13182590420533, verticalSpan: 0.005 },
    });

    const second = createManager(storage);
    second.manager.initialize();

    expect(second.state.getConfig().viewport).toEqual({
      centerRe: -0.743643887037151,
      centerIm: 0.13182590420533,
      verticalSpan: 0.005,
      aspectRatio: 1,
    });
  });

  it('loads, updates, and deletes custom presets through validated configuration', () => {
    const storage = createStorage();
    const { manager, state } = createManager(storage);
    manager.initialize();
    const preset = manager.createPreset('Test', {
      fractal: { fractalId: 'julia' },
      palette: { name: 'ocean' },
    });

    manager.loadPreset(preset.id);
    expect(state.getConfig()).toMatchObject({
      fractal: { fractalId: 'julia' },
      palette: { name: 'ocean' },
    });

    manager.updatePreset(preset.id, { name: 'Updated', config: {
      fractal: { fractalId: 'burning-ship' },
      viewport: { centerRe: -0.25 },
    } });
    expect(manager.getPreset(preset.id)).toMatchObject({
      name: 'Updated',
      config: {
        fractal: { fractalId: 'burning-ship' },
        viewport: { centerRe: -0.25 },
      },
    });

    manager.deletePreset(preset.id);
    expect(manager.getPreset(preset.id)).toBeNull();
  });

  it('reports invalid stored data and recovers to a valid empty store', () => {
    const storage = createStorage();
    storage.setItem('test:presets', '{bad json');
    const { manager } = createManager(storage);

    expect(() => manager.initialize()).not.toThrow();
    expect(manager.lastError).toMatchObject({ code: 'invalid-json' });
    expect(manager.getAllPresets()).toHaveLength(4);
  });

  it('rejects unsupported schema versions and protects built-in presets', () => {
    const storage = createStorage();
    storage.setItem('test:presets', JSON.stringify({
      schemaVersion: 999,
      customPresets: [],
      lastConfig: null,
    }));
    const { manager } = createManager(storage);

    manager.initialize();
    expect(manager.lastError).toMatchObject({ code: 'invalid-data' });
    expect(() => manager.deletePreset('mandelbrot-classic')).toThrow('Built-in');
  });
});
