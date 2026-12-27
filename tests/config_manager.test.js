import { describe, expect, it, vi } from 'vitest';
import { ConfigManager, defaultConfig } from '../src/core/config_manager.js';
import { StateManager } from '../src/core/state_manager.js';
import { Application } from '../src/core/app.js';

describe('ConfigManager', () => {
  it('exposes defaults, applies partial updates, and replaces with defaults for omitted fields', () => {
    const manager = new ConfigManager();
    expect(manager.getDefaults()).toEqual(defaultConfig);
    expect(manager.update({ fractal: { fractalId: 'julia' } }).fractal.fractalId).toBe('julia');
    expect(manager.replace({ palette: { name: 'ember' } }).fractal).toEqual(defaultConfig.fractal);
  });

  it('rejects invalid configuration without changing the state', () => {
    const state = new StateManager();
    const manager = new ConfigManager({ stateManager: state });
    const before = manager.getConfig();
    expect(() => manager.update({ renderer: { engine: 'invalid' } })).toThrow();
    expect(manager.getConfig()).toBe(before);
  });
});

describe('Application configuration events', () => {
  it('publishes committed changes with previous state, version, and changed groups', async () => {
    const app = new Application();
    const listener = vi.fn();
    app.eventBus.on('config:changed', listener);
    await app.updateConfig({ viewport: { centerRe: 0.25 }, palette: { invert: true } });

    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0][0]).toMatchObject({ version: 1, groups: ['viewport', 'palette'] });
    expect(listener.mock.calls[0][0].config.viewport.centerRe).toBe(0.25);
    await app.dispose();
  });

  it('applies zoom through the shared state manager', async () => {
    const app = new Application();
    const before = app.stateManager.getConfig().viewport;

    const viewport = app.zoom(2);

    expect(viewport.verticalSpan).toBe(before.verticalSpan / 2);
    expect(app.stateManager.getConfig().viewport).toBe(viewport);
    await app.dispose();
  });

  it('applies pan through the shared state manager', async () => {
    const app = new Application();
    const before = app.stateManager.getConfig().viewport;

    const viewport = app.pan(20, -10, 200, 100);

    expect(viewport.centerRe).toBeCloseTo(before.centerRe - 0.6);
    expect(viewport.centerIm).toBeCloseTo(before.centerIm - 0.3);
    expect(app.stateManager.getConfig().viewport).toBe(viewport);
    await app.dispose();
  });
});

describe('Application progressive rendering', () => {
  it('renders a reduced preview before the full final frame', async () => {
    const badge = { dataset: {}, textContent: '' };
    const container = {
      clientWidth: 800,
      clientHeight: 600,
      getBoundingClientRect: () => ({ width: 800, height: 600 }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const root = {
      innerHTML: '',
      querySelector(selector) {
        if (selector === '[data-canvas-container]') return container;
        if (selector === '[data-render-status]') return badge;
        return null;
      },
      querySelectorAll() {
        return [];
      },
    };
    const renderer = {
      initialize: vi.fn(async () => {}),
      dispose: vi.fn(async () => {}),
      setPalette: vi.fn(),
      resize: vi.fn((width, height, scale) => ({
        width: Math.round(width * scale),
        height: Math.round(height * scale),
      })),
      render: vi.fn(async (request, callbacks) => {
        callbacks.onProgress?.({ progress: 1 });
        return { renderId: request.renderId, status: 'completed' };
      }),
    };
    const app = new Application({ root, renderer });

    await app.initialize();
    await app.start();

    expect(renderer.render).toHaveBeenCalledTimes(2);
    expect(renderer.render.mock.calls[0][0]).toMatchObject({
      quality: { level: 'low', progressive: true },
      target: { width: 200, height: 150 },
      parameters: { maxIterations: 100 },
    });
    expect(renderer.render.mock.calls[1][0]).toMatchObject({
      quality: { level: 'high', progressive: true },
      target: { width: 800, height: 600 },
      parameters: { maxIterations: 500 },
    });
    expect(badge.textContent).toBe('READY');
    await app.dispose();
  });

  it('shows a render error in the status badge and notification region', async () => {
    const badge = { dataset: {}, textContent: '' };
    const notification = { textContent: '' };
    const container = {
      clientWidth: 800,
      clientHeight: 600,
      getBoundingClientRect: () => ({ width: 800, height: 600 }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const root = {
      innerHTML: '',
      querySelector(selector) {
        if (selector === '[data-canvas-container]') return container;
        if (selector === '[data-render-status]') return badge;
        if (selector === '[data-ui-notifications]') return notification;
        return null;
      },
      querySelectorAll() {
        return [];
      },
    };
    const renderer = {
      initialize: vi.fn(async () => {}),
      dispose: vi.fn(async () => {}),
      setPalette: vi.fn(),
      resize: vi.fn((width, height, scale) => ({
        width: Math.round(width * scale),
        height: Math.round(height * scale),
      })),
      render: vi.fn(async () => {
        throw new Error('Worker unavailable');
      }),
      cancel: vi.fn(async () => {}),
    };
    const app = new Application({ root, renderer });

    await app.initialize();
    await expect(app.start()).rejects.toThrow('Worker unavailable');

    expect(badge.dataset.renderState).toBe('error');
    expect(badge.textContent).toBe('ERROR');
    expect(notification.textContent).toBe('Ошибка рендеринга: Worker unavailable');
    await app.dispose();
  });

  it('does not switch engines after a manually selected engine fails', async () => {
    const badge = { dataset: {}, textContent: '' };
    const container = {
      clientWidth: 800,
      clientHeight: 600,
      getBoundingClientRect: () => ({ width: 800, height: 600 }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const root = {
      innerHTML: '',
      querySelector(selector) {
        if (selector === '[data-canvas-container]') return container;
        if (selector === '[data-render-status]') return badge;
        return null;
      },
      querySelectorAll() {
        return [];
      },
    };
    const renderer = {
      initialize: vi.fn(async () => {}),
      dispose: vi.fn(async () => {}),
      setPalette: vi.fn(),
      resize: vi.fn(),
      render: vi.fn(),
    };
    const engineManager = {
      selectEngine: vi.fn(async () => {
        const error = new Error('WebGL2 context is unavailable.');
        error.code = 'ENGINE_UNAVAILABLE';
        throw error;
      }),
    };
    const app = new Application({
      root,
      renderer,
      engineManager,
      initialState: { renderer: { engine: 'webgl2' } },
    });

    await app.initialize();
    await expect(app.start()).rejects.toThrow('WebGL2 context is unavailable.');

    expect(engineManager.selectEngine).toHaveBeenCalledOnce();
    expect(engineManager.selectEngine).toHaveBeenCalledWith(
      'webgl2',
      { precisionMode: 'standard' },
    );
    expect(renderer.render).not.toHaveBeenCalled();
    await app.dispose();
  });
});
