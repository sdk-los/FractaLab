import { describe, expect, it } from 'vitest';
import { complexToScreen, complexToNormalized, normalizedToComplex, normalizedToScreen, screenToComplex, screenToNormalized } from '../src/math/coordinates.js';

const viewport = { centerRe: -0.5, centerIm: 0.25, verticalSpan: 4, aspectRatio: 2 };

describe('coordinate mapping', () => {
  it('maps the center of the canvas to the viewport center', () => {
    expect(screenToComplex(99.5, 49.5, 200, 100, viewport)).toEqual({ re: -0.5, im: 0.25 });
  });

  it('preserves geometry across aspect ratios using canvas height as the unit', () => {
    expect(screenToComplex(249.5, 49.5, 300, 100, viewport)).toEqual({ re: 3.5, im: 0.25 });
    expect(screenToComplex(99.5, 49.5, 200, 100, viewport)).toEqual({ re: -0.5, im: 0.25 });
  });

  it('round trips screen, normalized, and complex coordinates', () => {
    const screen = { x: 35.25, y: 72.75 };
    const normalized = screenToNormalized(screen.x, screen.y, 320, 180);
    expect(normalizedToScreen(normalized.u, normalized.v, 320, 180).x).toBeCloseTo(screen.x);
    expect(normalizedToScreen(normalized.u, normalized.v, 320, 180).y).toBeCloseTo(screen.y);
    const point = screenToComplex(screen.x, screen.y, 320, 180, viewport);
    expect(complexToScreen(point, 320, 180, viewport).x).toBeCloseTo(screen.x);
    expect(complexToScreen(point, 320, 180, viewport).y).toBeCloseTo(screen.y);
    expect(normalizedToComplex(normalized.u, normalized.v, viewport)).toEqual(point);
    expect(complexToNormalized(point, viewport).u).toBeCloseTo(normalized.u);
  });

  it('rejects invalid dimensions and viewports', () => {
    expect(() => screenToNormalized(0, 0, 0, 10)).toThrow();
    expect(() => normalizedToComplex(0, 0, { ...viewport, verticalSpan: 0 })).toThrow();
  });
});
