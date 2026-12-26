const DEFAULT_MAX_DPR = 2;

function positiveFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
  return value;
}

/** Creates and sizes the canvas surface used by a rendering engine. */
export class CanvasManager {
  #container;
  #canvas;
  #context;
  #engineId = 'cpu';
  #devicePixelRatio;
  #maxDpr;
  #renderScale = 1;
  #cssWidth = 0;
  #cssHeight = 0;
  #canvasFactory;

  constructor({
    container,
    devicePixelRatio = globalThis.devicePixelRatio ?? 1,
    maxDpr = DEFAULT_MAX_DPR,
    renderScale = 1,
    canvasFactory,
  } = {}) {
    if (!container) throw new TypeError('A canvas container is required.');
    if (typeof devicePixelRatio !== 'number' || !Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) {
      throw new RangeError('devicePixelRatio must be a positive finite number.');
    }
    if (typeof maxDpr !== 'number' || !Number.isFinite(maxDpr) || maxDpr <= 0) {
      throw new RangeError('maxDpr must be a positive finite number.');
    }
    this.#container = container;
    this.#devicePixelRatio = devicePixelRatio;
    this.#maxDpr = maxDpr;
    this.#renderScale = positiveFinite(renderScale, 'renderScale');
    this.#canvasFactory = canvasFactory ?? (() => globalThis.document.createElement('canvas'));
  }

  get canvas() {
    return this.#canvas;
  }

  get context() {
    return this.#context;
  }

  get engineId() {
    return this.#engineId;
  }

  get renderSize() {
    return Object.freeze({ width: this.#canvas?.width ?? 0, height: this.#canvas?.height ?? 0 });
  }

  get cssSize() {
    return Object.freeze({ width: this.#cssWidth, height: this.#cssHeight });
  }

  getCanvas() {
    return this.#canvas;
  }

  getContext() {
    return this.#context;
  }

  getRenderSize() {
    return this.renderSize;
  }

  initialize() {
    if (this.#canvas) return this;
    this.activate('cpu');
    return this;
  }

  activate(engineId) {
    if (engineId !== 'cpu') throw new RangeError(`Unsupported canvas engine: ${engineId}.`);
    if (this.#canvas && this.#engineId === engineId) return this;

    const canvas = this.#canvasFactory();
    if (!canvas || typeof canvas.getContext !== 'function') {
      throw new TypeError('canvasFactory must create a canvas-like element.');
    }
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Unable to acquire a 2D canvas context.');

    this.#canvas?.remove();
    this.#canvas = canvas;
    this.#context = context;
    this.#engineId = engineId;
    canvas.className = 'fractal-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.#container.replaceChildren(canvas);
    context.imageSmoothingEnabled = false;

    if (this.#cssWidth && this.#cssHeight) this.resize(this.#cssWidth, this.#cssHeight);
    return this;
  }

  resize(width, height, renderScale = this.#renderScale) {
    positiveFinite(width, 'width');
    positiveFinite(height, 'height');
    positiveFinite(renderScale, 'renderScale');
    if (!this.#canvas) this.initialize();

    this.#cssWidth = width;
    this.#cssHeight = height;
    this.#renderScale = renderScale;
    const dpr = Math.min(this.#devicePixelRatio, this.#maxDpr);
    const targetWidth = Math.max(1, Math.round(width * dpr * renderScale));
    const targetHeight = Math.max(1, Math.round(height * dpr * renderScale));

    if (this.#canvas.width !== targetWidth) this.#canvas.width = targetWidth;
    if (this.#canvas.height !== targetHeight) this.#canvas.height = targetHeight;
    this.#context.imageSmoothingEnabled = false;
    return this.renderSize;
  }

  resizeToContainer(renderScale = this.#renderScale) {
    const bounds = this.#container.getBoundingClientRect?.();
    const width = bounds?.width || this.#container.clientWidth;
    const height = bounds?.height || this.#container.clientHeight;
    if (!width || !height) throw new RangeError('Canvas container has no usable size.');
    return this.resize(width, height, renderScale);
  }

  clear() {
    if (!this.#context || !this.#canvas) return;
    this.#context.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
  }

  dispose() {
    this.#canvas?.remove();
    this.#canvas = undefined;
    this.#context = undefined;
  }
}
