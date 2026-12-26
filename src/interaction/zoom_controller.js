import { Viewport } from '../rendering/viewport.js';
import { screenToNormalized } from '../math/coordinates.js';

function assertLimit(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
}

function resolveCursor(cursor) {
  if (cursor === undefined) return { u: 0, v: 0 };
  if (!cursor || typeof cursor !== 'object') throw new TypeError('cursor must be an object.');
  if ('u' in cursor || 'v' in cursor) {
    if (!('u' in cursor) || !('v' in cursor)) throw new TypeError('cursor must contain u and v.');
    return cursor;
  }
  if ('x' in cursor || 'y' in cursor) {
    if (!('x' in cursor) || !('y' in cursor) || !('width' in cursor) || !('height' in cursor)) {
      throw new TypeError('Screen cursor must contain x, y, width, and height.');
    }
    return screenToNormalized(cursor.x, cursor.y, cursor.width, cursor.height);
  }
  throw new TypeError('cursor must contain u and v or x, y, width, and height.');
}

/** Applies zoom changes to the canonical viewport stored in StateManager. */
export class ZoomController {
  #stateManager;
  #minVerticalSpan;
  #maxVerticalSpan;

  constructor({
    stateManager,
    minVerticalSpan = Number.MIN_VALUE,
    maxVerticalSpan = 1e100,
  }) {
    if (!stateManager || typeof stateManager.getConfig !== 'function' || typeof stateManager.update !== 'function') {
      throw new TypeError('ZoomController requires a compatible StateManager.');
    }
    assertLimit(minVerticalSpan, 'minVerticalSpan');
    assertLimit(maxVerticalSpan, 'maxVerticalSpan');
    if (maxVerticalSpan < minVerticalSpan) throw new RangeError('maxVerticalSpan must not be below minVerticalSpan.');
    this.#stateManager = stateManager;
    this.#minVerticalSpan = minVerticalSpan;
    this.#maxVerticalSpan = maxVerticalSpan;
  }

  zoom(factor, cursor) {
    const current = new Viewport(this.#stateManager.getConfig().viewport);
    const next = current.zoom(factor, resolveCursor(cursor), {
      minVerticalSpan: this.#minVerticalSpan,
      maxVerticalSpan: this.#maxVerticalSpan,
    });
    return this.#stateManager.update({ viewport: next }).viewport;
  }

  zoomAt(factor, cursor) {
    return this.zoom(factor, cursor);
  }

  bindWheel(element) {
    if (!element || typeof element.addEventListener !== 'function' || typeof element.removeEventListener !== 'function') {
      throw new TypeError('Wheel zoom requires a compatible element.');
    }

    const onWheel = (event) => {
      if (!this.#stateManager.getConfig().interface.wheelZoomEnabled || event.deltaY === 0) return;
      const bounds = element.getBoundingClientRect?.();
      const width = bounds?.width || element.clientWidth;
      const height = bounds?.height || element.clientHeight;
      if (!width || !height || !Number.isFinite(event.deltaY)) return;

      let deltaY = event.deltaY;
      if (event.deltaMode === 1) deltaY *= 16;
      if (event.deltaMode === 2) deltaY *= height;
      const factor = Math.max(0.5, Math.min(2, Math.exp(-deltaY * 0.001)));
      const x = event.clientX - (bounds?.left ?? 0);
      const y = event.clientY - (bounds?.top ?? 0);
      this.zoom(factor, { x, y, width, height });
      event.preventDefault?.();
    };

    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }
}
