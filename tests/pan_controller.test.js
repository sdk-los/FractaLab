import { describe, expect, it, vi } from 'vitest';
import { StateManager } from '../src/core/state_manager.js';
import { PanController } from '../src/interaction/pan_controller.js';

function createPointerTarget() {
  const listeners = new Map();
  return {
    listeners,
    clientWidth: 200,
    clientHeight: 100,
    classList: {
      values: new Set(),
      add(name) { this.values.add(name); },
      remove(name) { this.values.delete(name); },
    },
    setPointerCapture: vi.fn(),
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type);
    },
    dispatch(type, event) {
      listeners.get(type)?.({ preventDefault() {}, ...event });
    },
  };
}

describe('PanController', () => {
  it('moves the viewport by screen-space deltas', () => {
    const state = new StateManager();
    const controller = new PanController({ stateManager: state });
    const before = state.getConfig().viewport;

    const next = controller.pan(20, -10, 200, 100);

    expect(next.centerRe).toBeCloseTo(before.centerRe - 0.6);
    expect(next.centerIm).toBeCloseTo(before.centerIm - 0.3);
    expect(state.getConfig().viewport).toBe(next);
  });

  it('binds primary pointer drag and captures the pointer', () => {
    const state = new StateManager();
    const controller = new PanController({ stateManager: state });
    const target = createPointerTarget();
    controller.bind(target);

    target.dispatch('pointerdown', {
      pointerId: 7,
      pointerType: 'touch',
      isPrimary: true,
      clientX: 100,
      clientY: 50,
    });
    target.dispatch('pointermove', {
      pointerId: 7,
      clientX: 120,
      clientY: 40,
    });

    expect(target.setPointerCapture).toHaveBeenCalledWith(7);
    expect(target.classList.values.has('is-panning')).toBe(true);
    expect(state.getConfig().viewport.centerRe).toBeCloseTo(-1.1);
    expect(state.getConfig().viewport.centerIm).toBeCloseTo(-0.3);

    target.dispatch('pointerup', { pointerId: 7 });
    expect(target.classList.values.has('is-panning')).toBe(false);
  });
});
