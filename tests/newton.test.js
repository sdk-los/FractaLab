import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NEWTON_EPSILON,
  DEFAULT_NEWTON_SINGULARITY_THRESHOLD,
  NEWTON_ROOTS,
  newton,
} from '../src/fractals/newton.js';

describe('Newton fractal CPU reference for z^3 - 1', () => {
  it.each(NEWTON_ROOTS.map((root, index) => [root.re, root.im, index]))(
    'recognizes root %i at the starting point', (zRe, zIm, root) => {
      const result = newton(zRe, zIm, 20);
      expect(result).toMatchObject({ iteration: 0, status: 'converged', smoothIteration: null, root });
      expect(result.residual).toBeCloseTo(0, 14);
    },
  );

  it('converges to the expected roots from representative initial points', () => {
    expect(newton(0.8, 0.2, 50).root).toBe(0);
    expect(newton(-0.8, 0.2, 50).root).toBe(1);
    expect(newton(-0.8, -0.2, 50).root).toBe(2);
  });

  it('reports the derivative singularity at zero without assigning a root', () => {
    expect(newton(0, 0, 20)).toEqual({
      iteration: 0,
      status: 'singular',
      smoothIteration: null,
      root: -1,
      residual: null,
    });
  });

  it('reports a point that does not converge within the iteration limit', () => {
    expect(newton(0.8, 0.2, 1)).toEqual({
      iteration: 1,
      status: 'not_converged',
      smoothIteration: null,
      root: -1,
      residual: null,
    });
  });

  it('exports the documented defaults', () => {
    expect(DEFAULT_NEWTON_EPSILON).toBe(1e-6);
    expect(DEFAULT_NEWTON_SINGULARITY_THRESHOLD).toBe(1e-20);
  });

  it.each([
    [NaN, 0, 10], [0, Infinity, 10], [0, 0, 0], [0, 0, 1.5],
    [0.5, 0, 10, 0], [0.5, 0, 10, Infinity], [0.5, 0, 10, 1e-300, 0],
  ])('rejects invalid input', (...args) => {
    expect(newton(...args)).toEqual({
      iteration: 0,
      status: 'invalid',
      smoothIteration: null,
    });
  });

  it('returns invalid if finite inputs overflow during the orbit', () => {
    expect(newton(1e200, 0, 10).status).toBe('invalid');
  });
});
