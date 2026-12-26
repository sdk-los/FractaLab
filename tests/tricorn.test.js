import { describe, expect, it } from 'vitest';
import { tricorn } from '../src/fractals/tricorn.js';

describe('Tricorn CPU reference', () => {
  it('keeps c = 0 bounded', () => {
    expect(tricorn(0, 0, 30)).toEqual({ iteration: 30, status: 'bounded', smoothIteration: null });
  });

  it.each([[2, 0], [0, 2], [-2.1, 0], [0, -2]])('detects c = %s + %si escaping', (cRe, cIm) => {
    expect(tricorn(cRe, cIm, 20).status).toBe('escaped');
  });

  it('uses the conjugate-square sign for the imaginary component', () => {
    // For c = 1 + i, z2 = 1 - i; ordinary z^2 would instead give 1 + 3i and escape.
    expect(tricorn(1, 1, 2)).toEqual({ iteration: 2, status: 'bounded', smoothIteration: null });
    expect(tricorn(0, 3, 2).status).toBe('escaped');
  });

  it.each([[NaN, 0, 10], [0, Infinity, 10], [0, 0, 0], [0, 0, 1.5], [0, 0, 10, 0]])(
    'returns invalid for invalid input', (...args) => {
      expect(tricorn(...args)).toEqual({ iteration: 0, status: 'invalid', smoothIteration: null });
    },
  );

  it('returns invalid if the orbit overflows', () => {
    expect(tricorn(1e308, 0, 10).status).toBe('invalid');
  });
});
