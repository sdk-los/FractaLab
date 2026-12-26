import { describe, expect, it } from 'vitest';
import { CanvasManager } from '../src/rendering/canvas_manager.js';

function createCanvas() {
  const context = { imageSmoothingEnabled: true };
  return {
    width: 0,
    height: 0,
    style: {},
    className: '',
    attributes: {},
    getContext(type) {
      if (type !== '2d') return null;
      return context;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    remove() {},
  };
}

describe('CanvasManager', () => {
  it('creates a 2D canvas and applies DPR and render scale', () => {
    const children = [];
    const container = {
      replaceChildren(canvas) {
        children.splice(0, children.length, canvas);
      },
    };
    const canvas = createCanvas();
    const manager = new CanvasManager({
      container,
      devicePixelRatio: 3,
      maxDpr: 2,
      canvasFactory: () => canvas,
    });

    manager.initialize().resize(100, 50, 0.5);

    expect(children).toEqual([canvas]);
    expect(manager.renderSize).toEqual({ width: 100, height: 50 });
    expect(canvas.width).toBe(100);
    expect(canvas.height).toBe(50);
    expect(canvas.className).toBe('fractal-canvas');
  });

  it('rejects invalid dimensions', () => {
    const manager = new CanvasManager({
      container: { replaceChildren() {} },
      canvasFactory: createCanvas,
    });
    expect(() => manager.resize(0, 10)).toThrow(RangeError);
  });
});
