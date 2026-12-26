import { describe, expect, it } from 'vitest';
import { add, complex, magnitudeSquared, multiply, square, subtract } from '../src/math/complex.js';

describe('complex arithmetic', () => {
  it('creates values and adds and subtracts them', () => {
    expect(complex(2, -3)).toEqual({ re: 2, im: -3 });
    expect(add({ re: 2, im: 3 }, { re: -5, im: 4 })).toEqual({ re: -3, im: 7 });
    expect(subtract({ re: 2, im: 3 }, { re: -5, im: 4 })).toEqual({ re: 7, im: -1 });
  });

  it('multiplies, squares, and computes squared magnitude', () => {
    const z = { re: 3, im: 2 };
    expect(multiply(z, { re: -1, im: 4 })).toEqual({ re: -11, im: 10 });
    expect(square(z)).toEqual({ re: 5, im: 12 });
    expect(magnitudeSquared(z)).toBe(13);
  });

  it('rejects invalid complex values', () => {
    expect(() => complex(Infinity, 0)).toThrow();
    expect(() => add({ re: NaN, im: 0 }, { re: 0, im: 0 })).toThrow();
  });
});
