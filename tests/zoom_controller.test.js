import { describe, expect, it, vi } from 'vitest';
import { StateManager } from '../src/core/state_manager.js';
import { ZoomController } from '../src/interaction/zoom_controller.js';

function createWheelTarget() {
  const listeners = new Map();
  return {
    listeners,
    clientWidth: 200,
    clientHeight: 100,
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type);
    },
    getBoundingClientRect() {
      return { width: 200, height: 100, left: 10, top: 20 };
    },
    dispatch(type, event) {
      listeners.get(type)?.({ preventDefault() {}, ...event });
    },
  };
}

describe('ZoomController', () => {
  it('updates the shared state and preserves the cursor point', () => {
    const state = new StateManager();
    const listener = vi.fn();
    state.subscribe(listener);
    const controller = new ZoomController({ stateManager: state });
    const cursor = { u: 0.25, v: -0.5 };
    const before = state.getConfig().viewport;
    const pointBefore = {
      re: before.centerRe + cursor.u * before.verticalSpan,
      im: before.centerIm + cursor.v * before.verticalSpan,
    };

    const next = controller.zoom(2, cursor);

    expect(next.verticalSpan).toBe(before.verticalSpan / 2);
    expect(next.centerRe + cursor.u * next.verticalSpan).toBeCloseTo(pointBefore.re);
    expect(next.centerIm + cursor.v * next.verticalSpan).toBeCloseTo(pointBefore.im);
    expect(state.getConfig().viewport).toBe(next);
    expect(listener).toHaveBeenCalledOnce();
  });

  it('accepts screen cursor coordinates and rejects invalid changes atomically', () => {
    const state = new StateManager();
    const controller = new ZoomController({ stateManager: state });

    controller.zoom(2, { x: 150, y: 50, width: 200, height: 100 });
    expect(state.getConfig().viewport.verticalSpan).toBe(1.5);
    const before = state.getConfig();
    expect(() => controller.zoom(-1)).toThrow();
    expect(state.getConfig()).toBe(before);
  });

  it('binds wheel zoom and respects the interface setting', () => {
    const state = new StateManager();
    const controller = new ZoomController({ stateManager: state });
    const target = createWheelTarget();
    controller.bindWheel(target);

    target.dispatch('wheel', { deltaY: -100, deltaMode: 0, clientX: 110, clientY: 70 });
    expect(state.getConfig().viewport.verticalSpan).toBeCloseTo(3 / Math.exp(0.1));

    state.update({ interface: { wheelZoomEnabled: false } });
    const disabledViewport = state.getConfig().viewport;
    target.dispatch('wheel', { deltaY: -100, deltaMode: 0, clientX: 110, clientY: 70 });
    expect(state.getConfig().viewport).toBe(disabledViewport);
  });
});
