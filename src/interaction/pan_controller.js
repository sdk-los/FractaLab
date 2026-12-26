import { Viewport } from '../rendering/viewport.js';

function assertFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
}

function assertDimension(value, name) {
  assertFinite(value, name);
  if (value <= 0) throw new RangeError(`${name} must be positive.`);
}

/** Applies pointer-driven pan changes to the canonical viewport stored in StateManager. */
export class PanController {
  #stateManager;
  #cleanup;
  #pointerId;
  #lastX;
  #lastY;

  constructor({ stateManager }) {
    if (!stateManager || typeof stateManager.getConfig !== 'function' || typeof stateManager.update !== 'function') {
      throw new TypeError('PanController requires a compatible StateManager.');
    }
    this.#stateManager = stateManager;
  }

  pan(deltaX, deltaY, width, height) {
    assertFinite(deltaX, 'deltaX');
    assertFinite(deltaY, 'deltaY');
    assertDimension(width, 'width');
    assertDimension(height, 'height');

    const current = new Viewport(this.#stateManager.getConfig().viewport);
    const next = current.pan(deltaX / height, -deltaY / height);
    return this.#stateManager.update({ viewport: next }).viewport;
  }

  bind(element) {
    if (!element || typeof element.addEventListener !== 'function' || typeof element.removeEventListener !== 'function') {
      throw new TypeError('A pointer event target is required.');
    }
    this.#cleanup?.();

    const onPointerDown = (event) => {
      if (event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
      this.#pointerId = event.pointerId;
      this.#lastX = event.clientX;
      this.#lastY = event.clientY;
      element.classList?.add('is-panning');
      element.setPointerCapture?.(event.pointerId);
      event.preventDefault?.();
    };

    const onPointerMove = (event) => {
      if (event.pointerId !== this.#pointerId) return;
      const bounds = element.getBoundingClientRect?.();
      const width = bounds?.width || element.clientWidth;
      const height = bounds?.height || element.clientHeight;
      if (!width || !height) return;
      const deltaX = event.clientX - this.#lastX;
      const deltaY = event.clientY - this.#lastY;
      this.#lastX = event.clientX;
      this.#lastY = event.clientY;
      this.pan(deltaX, deltaY, width, height);
      event.preventDefault?.();
    };

    const onPointerEnd = (event) => {
      if (event.pointerId !== this.#pointerId) return;
      this.#resetPointer(element);
    };

    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerEnd);
    element.addEventListener('pointercancel', onPointerEnd);
    element.addEventListener('lostpointercapture', onPointerEnd);

    const cleanup = () => {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerEnd);
      element.removeEventListener('pointercancel', onPointerEnd);
      element.removeEventListener('lostpointercapture', onPointerEnd);
      this.#resetPointer(element);
      if (this.#cleanup === cleanup) this.#cleanup = undefined;
    };
    this.#cleanup = cleanup;
    return cleanup;
  }

  dispose() {
    this.#cleanup?.();
  }

  #resetPointer(element) {
    this.#pointerId = undefined;
    this.#lastX = undefined;
    this.#lastY = undefined;
    element.classList?.remove('is-panning');
  }
}
