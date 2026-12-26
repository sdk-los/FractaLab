import { describe, expect, it } from 'vitest';
import { PaletteManager } from '../src/palettes/palette_manager.js';

function frame(status = [0], smoothIteration = [32]) {
  return {
    width: status.length,
    height: 1,
    data: {
      iteration: new Uint32Array(status.length),
      smoothIteration: new Float32Array(smoothIteration),
      status: new Uint8Array(status),
    },
  };
}

describe('PaletteManager', () => {
  it('interpolates gradients and applies palette adjustments', () => {
    const manager = new PaletteManager();
    const result = manager.colorize(frame(), {
      name: 'classic',
      offset: 0,
      saturation: 0,
      brightness: 1,
      invert: false,
    });
    expect([...result.slice(0, 3)]).toEqual([112, 112, 112]);
  });

  it('uses separate Newton root and convergence rules', () => {
    const manager = new PaletteManager();
    const result = manager.colorize({
      width: 4,
      height: 1,
      data: {
        iteration: new Uint32Array([1, 1, 1, 1]),
        smoothIteration: new Float32Array([Number.NaN, Number.NaN, Number.NaN, Number.NaN]),
        status: new Uint8Array([2, 2, 2, 3]),
        rootIndex: new Uint8Array([0, 1, 2, 255]),
      },
    }, { name: 'classic', offset: 0, saturation: 1, brightness: 1, invert: false });

    expect([...result.slice(0, 3)]).toEqual([30, 100, 96]);
    expect([...result.slice(4, 7)]).toEqual([74, 45, 105]);
    expect([...result.slice(8, 11)]).toEqual([186, 92, 58]);
    expect([...result.slice(12, 15)]).toEqual([120, 30, 45]);
  });

  it('registers custom palettes and rejects invalid definitions', () => {
    const manager = new PaletteManager();
    manager.register('custom', {
      stops: [{ position: 0, color: [0, 0, 0] }, { position: 1, color: [255, 255, 255] }],
    });
    expect(manager.paletteNames).toContain('custom');
    expect(() => manager.register('broken', { stops: [] })).toThrow(RangeError);
  });
});
