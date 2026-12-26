import { describe, expect, it } from 'vitest';
import { julia } from '../src/fractals/julia.js';

describe('Julia CPU reference', () => {
  it.each([[0, 0], [0.5, 0]])('keeps z0 = %s + %si bounded for c = 0', (zRe, zIm) => {
    expect(julia(zRe, zIm, 0, 0, 20)).toEqual({
      iteration: 20, status: 'bounded', smoothIteration: null,
    });
  });

  it.each([[2, 0], [0, 2]])('detects z0 = %s + %si escaping for c = 0', (zRe, zIm) => {
    const result = julia(zRe, zIm, 0, 0, 20);
    expect(result.status).toBe('escaped');
    expect(result.iteration).toBeGreaterThan(0);
    expect(Number.isFinite(result.smoothIteration)).toBe(true);
  });

  it('uses the configurable parameter c', () => {
    expect(julia(0, 0, 0, 0, 10).status).toBe('bounded');
    expect(julia(0, 0, 3, 0, 10).status).toBe('escaped');
  });

  it.each([
    [Number.NaN, 0, 0, 0, 10], [0, 0, 0, Infinity, 10],
    [0, 0, 0, 0, 0], [0, 0, 0, 0, 1.5], [0, 0, 0, 0, 10, 0],
  ])('returns invalid for invalid input', (...args) => {
    expect(julia(...args)).toEqual({ iteration: 0, status: 'invalid', smoothIteration: null });
  });

  it('returns invalid if the orbit overflows', () => {
    expect(julia(1e308, 0, 0, 0, 10)).toEqual({
      iteration: 1, status: 'invalid', smoothIteration: null,
    });
  });
});
