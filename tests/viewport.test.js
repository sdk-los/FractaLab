import { describe, expect, it } from 'vitest';
import { Viewport } from '../src/rendering/viewport.js';

const initial = {
  centerRe: -0.5,
  centerIm: 0,
  verticalSpan: 3,
  aspectRatio: 1,
};

describe('Viewport', () => {
  it('changes scale around the canvas center', () => {
    const next = new Viewport(initial).zoom(2);
    expect(next).toEqual({ ...initial, verticalSpan: 1.5 });
  });

  it('preserves the complex point below the cursor', () => {
    const viewport = new Viewport(initial);
    const cursor = { u: 0.25, v: -0.5 };
    const pointBefore = {
      re: viewport.centerRe + cursor.u * viewport.verticalSpan,
      im: viewport.centerIm + cursor.v * viewport.verticalSpan,
    };
    const next = viewport.zoom(4, cursor);
    expect(next.centerRe + cursor.u * next.verticalSpan).toBeCloseTo(pointBefore.re);
    expect(next.centerIm + cursor.v * next.verticalSpan).toBeCloseTo(pointBefore.im);
  });

  it('rejects invalid factors and limits the vertical span', () => {
    const viewport = new Viewport(initial);
    expect(() => viewport.zoom(0)).toThrow();
    expect(() => viewport.zoom(Number.NaN)).toThrow();
    expect(viewport.zoom(1e300, undefined, { minVerticalSpan: 1e-12, maxVerticalSpan: 10 }).verticalSpan).toBe(1e-12);
    expect(viewport.zoom(1e-300, undefined, { minVerticalSpan: 1e-12, maxVerticalSpan: 10 }).verticalSpan).toBe(10);
  });

  it('moves the center in the opposite direction from the screen delta', () => {
    const next = new Viewport(initial).pan(0.25, -0.5);
    expect(next.centerRe).toBe(-1.25);
    expect(next.centerIm).toBe(1.5);
  });
});
