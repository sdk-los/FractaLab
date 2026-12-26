function assertFinite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be a finite number.`);
}

function assertViewport(viewport) {
  if (!viewport || typeof viewport !== 'object') throw new TypeError('viewport must be an object.');
  assertFinite(viewport.centerRe, 'viewport.centerRe');
  assertFinite(viewport.centerIm, 'viewport.centerIm');
  assertFinite(viewport.verticalSpan, 'viewport.verticalSpan');
  assertFinite(viewport.aspectRatio, 'viewport.aspectRatio');
  if (viewport.verticalSpan <= 0 || viewport.aspectRatio <= 0) throw new RangeError('Viewport span and aspectRatio must be positive.');
}

function assertDimensions(width, height) {
  assertFinite(width, 'width');
  assertFinite(height, 'height');
  if (width <= 0 || height <= 0) throw new RangeError('Canvas dimensions must be positive.');
}

/** Maps a pixel-space position to normalized offsets measured in canvas heights. */
export function screenToNormalized(x, y, width, height) {
  assertDimensions(width, height);
  assertFinite(x, 'x');
  assertFinite(y, 'y');
  return { u: (x + 0.5 - width / 2) / height, v: (height / 2 - y - 0.5) / height };
}

/** Maps normalized offsets (in canvas heights) to pixel-space positions. */
export function normalizedToScreen(u, v, width, height) {
  assertDimensions(width, height);
  assertFinite(u, 'u');
  assertFinite(v, 'v');
  return { x: u * height + width / 2 - 0.5, y: height / 2 - v * height - 0.5 };
}

export function normalizedToComplex(u, v, viewport) {
  assertViewport(viewport);
  assertFinite(u, 'u');
  assertFinite(v, 'v');
  return {
    re: viewport.centerRe + u * viewport.verticalSpan,
    im: viewport.centerIm + v * viewport.verticalSpan
  };
}

export function complexToNormalized(point, viewport) {
  assertViewport(viewport);
  if (!point || typeof point !== 'object') throw new TypeError('point must be a complex number.');
  assertFinite(point.re, 'point.re');
  assertFinite(point.im, 'point.im');
  return {
    u: (point.re - viewport.centerRe) / viewport.verticalSpan,
    v: (point.im - viewport.centerIm) / viewport.verticalSpan
  };
}

export function screenToComplex(x, y, width, height, viewport) {
  const { u, v } = screenToNormalized(x, y, width, height);
  return normalizedToComplex(u, v, viewport);
}

export function complexToScreen(point, width, height, viewport) {
  const { u, v } = complexToNormalized(point, viewport);
  return normalizedToScreen(u, v, width, height);
}
