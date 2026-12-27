import { describe, expect, it, vi } from 'vitest';
import { StateManager, defaultState } from '../src/core/state_manager.js';

describe('StateManager', () => {
  it('starts with the documented groups and protects state from mutation', () => {
    const manager = new StateManager();
    expect(manager.getState()).toEqual(defaultState);
    expect(Object.isFrozen(manager.getState().viewport)).toBe(true);
    expect(() => { manager.getState().viewport.centerRe = 4; }).toThrow();
  });

  it('merges partial group updates, versions the state, and notifies subscribers', () => {
    const manager = new StateManager();
    const listener = vi.fn();
    const unsubscribe = manager.subscribe(listener);
    const previous = manager.getState();

    const next = manager.update({ viewport: { centerRe: -0.25 }, palette: { invert: true } });

    expect(next.viewport).toEqual({ ...previous.viewport, centerRe: -0.25 });
    expect(next.palette.invert).toBe(true);
    expect(next.fractal).toBe(previous.fractal);
    expect(manager.version).toBe(1);
    expect(listener).toHaveBeenCalledWith(next, previous, 1);
    unsubscribe();
    manager.update({ viewport: { centerIm: 0.2 } });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown fields, invalid types, and out of range values without changing state', () => {
    const manager = new StateManager();
    const before = manager.getState();

    expect(() => manager.update({ viewport: { centerRe: Number.NaN } })).toThrow();
    expect(() => manager.update({ renderer: { engine: 'unknown' } })).toThrow();
    expect(() => manager.update({ interface: { showStats: 'yes' } })).toThrow();
    expect(() => manager.update({ interface: { showCenterLines: 'yes' } })).toThrow();
    expect(() => manager.update({ viewport: { typo: 1 } })).toThrow();
    expect(() => manager.update({ fractal: { parameters: { c: { re: Number.POSITIVE_INFINITY } } } })).toThrow();
    expect(() => manager.update({ unknown: {} })).toThrow();
    expect(manager.getState()).toBe(before);
    expect(manager.version).toBe(0);
  });

  it('replaces configuration with validated defaults for omitted fields', () => {
    const manager = new StateManager();
    const next = manager.replace({ fractal: { fractalId: 'julia' } });
    expect(next.fractal.fractalId).toBe('julia');
    expect(next.fractal.maxIterations).toBe(defaultState.fractal.maxIterations);
    expect(next.viewport).toEqual(defaultState.viewport);
    expect(manager.version).toBe(1);
  });
});
