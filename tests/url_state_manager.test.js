import { describe, expect, it, vi } from 'vitest';
import { StateManager } from '../src/core/state_manager.js';
import { URLStateManager } from '../src/core/url_state_manager.js';

function createBrowser(search = '') {
  const location = {
    href: `https://fracta.test/app${search}#workspace`,
    search,
  };
  const history = {
    state: { previous: true },
    replaceState: vi.fn(),
  };
  return { location, history };
}

describe('URLStateManager', () => {
  it('round-trips deep-zoom values without losing Number precision', () => {
    const state = new StateManager();
    const manager = new URLStateManager({ stateManager: state });
    const config = state.getConfig();
    const deepZoomConfig = {
      ...config,
      viewport: {
        ...config.viewport,
        centerRe: -1.2345678901234567e-100,
        centerIm: 9.876543210987654e-100,
        verticalSpan: 5e-324,
      },
      fractal: {
        ...config.fractal,
        parameters: { cRe: -0.12345678901234568, cIm: 0.9876543210987654, degree: 5 },
      },
    };

    const restored = manager.deserialize(manager.serialize(deepZoomConfig));

    expect(restored.viewport.centerRe).toBe(deepZoomConfig.viewport.centerRe);
    expect(restored.viewport.centerIm).toBe(deepZoomConfig.viewport.centerIm);
    expect(restored.viewport.verticalSpan).toBe(deepZoomConfig.viewport.verticalSpan);
    expect(restored.fractal.parameters).toEqual(deepZoomConfig.fractal.parameters);
  });

  it('loads URL state and writes subsequent state changes', () => {
    const state = new StateManager();
    const browser = createBrowser('?fractal=julia&centerRe=-0.75&centerIm=0.125&verticalSpan=0.01&maxIterations=750&palette=fire&parameters=%7B%22cRe%22%3A-0.8%2C%22cIm%22%3A0.156%7D');
    const manager = new URLStateManager({
      stateManager: state,
      location: browser.location,
      history: browser.history,
    });

    manager.initialize();

    expect(state.getConfig()).toMatchObject({
      fractal: {
        fractalId: 'julia',
        maxIterations: 750,
        parameters: { cRe: -0.8, cIm: 0.156 },
      },
      viewport: { centerRe: -0.75, centerIm: 0.125, verticalSpan: 0.01 },
      palette: { name: 'fire' },
    });
    expect(browser.history.replaceState).toHaveBeenCalled();

    state.update({ viewport: { centerRe: -0.5 } });
    const writtenUrl = browser.history.replaceState.mock.lastCall[2];
    expect(writtenUrl).toContain('centerRe=-0.5');
    expect(writtenUrl).toContain('#workspace');

    manager.dispose();
  });

  it('rejects malformed URL values', () => {
    const state = new StateManager();
    const manager = new URLStateManager({ stateManager: state });

    expect(() => manager.deserialize('?centerRe=not-a-number')).toThrow('finite number');
    expect(() => manager.deserialize('?parameters=%7Bbad')).toThrow('valid JSON');
  });
});
