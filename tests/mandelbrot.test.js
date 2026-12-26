import { describe, expect, it } from 'vitest';
import { DEFAULT_ESCAPE_RADIUS, mandelbrot } from '../src/fractals/mandelbrot.js';

describe('Mandelbrot CPU reference', () => {
  it.each([
    [0, 0],
    [-1, 0],
    [-0.5, 0],
  ])('keeps c = %s + %si bounded through the iteration limit', (cRe, cIm) => {
    expect(mandelbrot(cRe, cIm, 100)).toEqual({
      iteration: 100,
      status: 'bounded',
      smoothIteration: null,
    });
  });

  it.each([
    [1, 0],
    [2, 0],
    [0, 2],
  ])('detects c = %s + %si as escaped', (cRe, cIm) => {
    const result = mandelbrot(cRe, cIm, 100);

    expect(result.status).toBe('escaped');
    expect(result.iteration).toBeGreaterThan(0);
    expect(result.iteration).toBeLessThan(100);
    expect(Number.isFinite(result.smoothIteration)).toBe(true);
  });

  it('uses the documented default radius and checks escape after each iteration', () => {
    expect(DEFAULT_ESCAPE_RADIUS).toBe(2);
    expect(mandelbrot(3, 0, 1)).toEqual({
      iteration: 1,
      status: 'escaped',
      smoothIteration: expect.any(Number),
    });
  });

  it('uses a strict greater-than comparison at the escape radius', () => {
    // With c=2, z1 is exactly on radius 2, so it does not escape until z2=6.
    expect(mandelbrot(2, 0, 1, 2).status).toBe('bounded');
    expect(mandelbrot(2, 0, 1, 2).iteration).toBe(1);
    expect(mandelbrot(2, 0, 2, 2).iteration).toBe(2);
  });

  it('returns the quadratic smooth iteration value for an escaped point', () => {
    const result = mandelbrot(3, 0, 10);
    const expected = 2 - Math.log(Math.log(3)) / Math.LN2;

    expect(result.status).toBe('escaped');
    expect(result.iteration).toBe(1);
    expect(result.smoothIteration).toBeCloseTo(expected, 12);
  });

  it('keeps smooth iteration separate from bounded classification', () => {
    const result = mandelbrot(-0.5, 0, 20);

    expect(result.status).toBe('bounded');
    expect(result.smoothIteration).toBeNull();
  });

  it.each([
    [Number.NaN, 0, 10, 2],
    [0, Number.POSITIVE_INFINITY, 10, 2],
    [0, 0, 0, 2],
    [0, 0, 1.5, 2],
    [0, 0, 10, 0],
    [0, 0, 10, Number.POSITIVE_INFINITY],
  ])('returns invalid for invalid input (%s, %s, %s, %s)', (...args) => {
    expect(mandelbrot(...args)).toEqual({
      iteration: 0,
      status: 'invalid',
      smoothIteration: null,
    });
  });

  it('returns invalid when finite inputs overflow during orbit calculation', () => {
    expect(mandelbrot(1e308, 0, 20)).toEqual({
      iteration: 1,
      status: 'invalid',
      smoothIteration: null,
    });
  });
});
