const DEFAULT_MIN_VERTICAL_SPAN = Number.MIN_VALUE;
const DEFAULT_MAX_VERTICAL_SPAN = 1e100;

function assertFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
}

function assertCursor(cursor) {
  if (!cursor || typeof cursor !== 'object') throw new TypeError('cursor must be an object.');
  assertFinite(cursor.u, 'cursor.u');
  assertFinite(cursor.v, 'cursor.v');
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

/** Immutable canonical representation of a complex-plane viewport. */
export class Viewport {
  #config;

  constructor(config) {
    if (!config || typeof config !== 'object') throw new TypeError('viewport config must be an object.');
    const { centerRe, centerIm, verticalSpan, aspectRatio } = config;
    assertFinite(centerRe, 'centerRe');
    assertFinite(centerIm, 'centerIm');
    assertFinite(verticalSpan, 'verticalSpan');
    assertFinite(aspectRatio, 'aspectRatio');
    if (verticalSpan <= 0 || aspectRatio <= 0) {
      throw new RangeError('verticalSpan and aspectRatio must be positive.');
    }
    this.#config = Object.freeze({ centerRe, centerIm, verticalSpan, aspectRatio });
  }

  get config() {
    return this.#config;
  }

  get centerRe() {
    return this.#config.centerRe;
  }

  get centerIm() {
    return this.#config.centerIm;
  }

  get verticalSpan() {
    return this.#config.verticalSpan;
  }

  get aspectRatio() {
    return this.#config.aspectRatio;
  }

  /**
   * Returns a viewport with a changed scale.
   * factor > 1 zooms in; cursor offsets are measured in canvas heights.
   */
  zoom(factor, cursor = { u: 0, v: 0 }, {
    minVerticalSpan = DEFAULT_MIN_VERTICAL_SPAN,
    maxVerticalSpan = DEFAULT_MAX_VERTICAL_SPAN,
  } = {}) {
    assertFinite(factor, 'factor');
    assertFinite(minVerticalSpan, 'minVerticalSpan');
    assertFinite(maxVerticalSpan, 'maxVerticalSpan');
    assertCursor(cursor);
    if (factor <= 0) throw new RangeError('factor must be positive.');
    if (minVerticalSpan <= 0 || maxVerticalSpan < minVerticalSpan) {
      throw new RangeError('Vertical span limits are invalid.');
    }

    const nextSpan = clamp(this.#config.verticalSpan / factor, minVerticalSpan, maxVerticalSpan);
    const cursorRe = this.#config.centerRe + cursor.u * this.#config.verticalSpan;
    const cursorIm = this.#config.centerIm + cursor.v * this.#config.verticalSpan;
    const centerRe = cursorRe - cursor.u * nextSpan;
    const centerIm = cursorIm - cursor.v * nextSpan;
    assertFinite(centerRe, 'centerRe');
    assertFinite(centerIm, 'centerIm');

    return new Viewport({
      ...this.#config,
      centerRe,
      centerIm,
      verticalSpan: nextSpan,
    }).config;
  }

  /** Returns a viewport moved by normalized offsets measured in canvas heights. */
  pan(u, v) {
    assertFinite(u, 'u');
    assertFinite(v, 'v');
    const centerRe = this.#config.centerRe - u * this.#config.verticalSpan;
    const centerIm = this.#config.centerIm - v * this.#config.verticalSpan;
    assertFinite(centerRe, 'centerRe');
    assertFinite(centerIm, 'centerIm');

    return new Viewport({
      ...this.#config,
      centerRe,
      centerIm,
    }).config;
  }
}

export { DEFAULT_MIN_VERTICAL_SPAN, DEFAULT_MAX_VERTICAL_SPAN };
