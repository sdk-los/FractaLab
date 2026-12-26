import { describe, expect, it } from 'vitest';
import { mandelbrot } from '../src/fractals/mandelbrot.js';
import { MAX_MULTIBROT_DEGREE, MIN_MULTIBROT_DEGREE, multibrot } from '../src/fractals/multibrot.js';

describe('Multibrot CPU reference', () => {
  it.each([[-1, 0], [0, 0], [-0.5, 0], [1, 0], [2, 0], [3, 0], [0, 2]])(
    'matches Mandelbrot at degree 2 for c = %s + %si', (cRe, cIm) => {
      expect(multibrot(cRe, cIm, 50, 2)).toEqual(mandelbrot(cRe, cIm, 50));
    },
  );

  it.each([3, 4, 5, 6])('supports degree %i with bounded and escaped points', (degree) => {
    expect(multibrot(0, 0, 20, degree)).toEqual({ iteration: 20, status: 'bounded', smoothIteration: null });
    expect(multibrot(2, 0, 20, degree).status).toBe('escaped');
  });

  it('exports the inclusive supported degree range', () => {
    expect([MIN_MULTIBROT_DEGREE, MAX_MULTIBROT_DEGREE]).toEqual([2, 6]);
  });

  it.each([0, 1, 1.5, 7, NaN, Infinity])('rejects unsupported degree %s', (degree) => {
    expect(multibrot(0, 0, 10, degree)).toEqual({ iteration: 0, status: 'invalid', smoothIteration: null });
  });

  it.each([[NaN, 0, 10], [0, Infinity, 10], [0, 0, 0], [0, 0, 1.5]])(
    'rejects invalid orbit input', (...args) => {
      expect(multibrot(...args)).toEqual({ iteration: 0, status: 'invalid', smoothIteration: null });
    },
  );

  it('returns invalid if the orbit overflows', () => {
    expect(multibrot(1e308, 0, 10, 3).status).toBe('invalid');
  });
});
