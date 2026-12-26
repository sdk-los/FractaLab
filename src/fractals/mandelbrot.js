const DEFAULT_ESCAPE_RADIUS = 2;

function validFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Evaluate one point of the Mandelbrot set using z(n + 1) = z(n)^2 + c.
 * Results follow the shared fractal status contract. Bounded points have a
 * null smoothIteration because smooth coloring is defined only after escape.
 */
export function mandelbrot(cRe, cIm, maxIterations, escapeRadius = DEFAULT_ESCAPE_RADIUS) {
  if (!validFiniteNumber(cRe) || !validFiniteNumber(cIm)
      || !Number.isSafeInteger(maxIterations) || maxIterations < 1
      || !validFiniteNumber(escapeRadius) || escapeRadius <= 0) {
    return { iteration: 0, status: 'invalid', smoothIteration: null };
  }

  const escapeRadiusSquared = escapeRadius * escapeRadius;
  if (!Number.isFinite(escapeRadiusSquared)) {
    return { iteration: 0, status: 'invalid', smoothIteration: null };
  }

  let zRe = 0;
  let zIm = 0;

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const zReSquared = zRe * zRe;
    const zImSquared = zIm * zIm;
    const magnitudeSquared = zReSquared + zImSquared;
    if (!Number.isFinite(magnitudeSquared)) {
      return { iteration, status: 'invalid', smoothIteration: null };
    }

    const nextRe = zReSquared - zImSquared + cRe;
    const nextIm = 2 * zRe * zIm + cIm;
    if (!Number.isFinite(nextRe) || !Number.isFinite(nextIm)) {
      return { iteration: iteration + 1, status: 'invalid', smoothIteration: null };
    }

    zRe = nextRe;
    zIm = nextIm;
    const nextMagnitudeSquared = zRe * zRe + zIm * zIm;
    if (!Number.isFinite(nextMagnitudeSquared)) {
      return { iteration: iteration + 1, status: 'invalid', smoothIteration: null };
    }

    if (nextMagnitudeSquared > escapeRadiusSquared) {
      // Smooth iteration for the quadratic Mandelbrot, using the escaped z.
      const logMagnitude = Math.log(Math.sqrt(nextMagnitudeSquared));
      const smoothIteration = iteration + 2 - Math.log(logMagnitude) / Math.LN2;
      if (!Number.isFinite(smoothIteration)) {
        return { iteration: iteration + 1, status: 'invalid', smoothIteration: null };
      }
      return { iteration: iteration + 1, status: 'escaped', smoothIteration };
    }
  }

  return { iteration: maxIterations, status: 'bounded', smoothIteration: null };
}

export { DEFAULT_ESCAPE_RADIUS };
