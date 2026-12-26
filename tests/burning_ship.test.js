import { describe, expect, it } from 'vitest';
import { burningShip } from '../src/fractals/burning_ship.js';

describe('Burning Ship CPU reference', () => {
  it('keeps c = 0 bounded', () => {
    expect(burningShip(0, 0, 30)).toEqual({
      iteration: 30, status: 'bounded', smoothIteration: null,
    });
  });

  it.each([[2, 0], [0, 2], [-2.1, 0], [0, -2]])('detects c = %s + %si escaping', (cRe, cIm) => {
    const result = burningShip(cRe, cIm, 20);
    expect(result.status).toBe('escaped');
    expect(Number.isFinite(result.smoothIteration)).toBe(true);
  });

  it('uses the Burning Ship absolute-value recurrence', () => {
    // c = -1 - i first reaches -1 - i, then (|z|)^2 + c = -i.
    expect(burningShip(-1, -1, 2)).toEqual({
      iteration: 2, status: 'bounded', smoothIteration: null,
    });
  });

  it.each([
    [Number.NaN, 0, 10], [0, Infinity, 10], [0, 0, 0], [0, 0, 1.5], [0, 0, 10, 0],
  ])('returns invalid for invalid input', (...args) => {
    expect(burningShip(...args)).toEqual({ iteration: 0, status: 'invalid', smoothIteration: null });
  });

  it('returns invalid if the orbit overflows', () => {
    expect(burningShip(1e308, 0, 10)).toEqual({
      iteration: 1, status: 'invalid', smoothIteration: null,
    });
  });
});
