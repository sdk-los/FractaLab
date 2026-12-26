import {
  DEFAULT_ESCAPE_RADIUS,
  boundedResult,
  escapedResult,
  invalidResult,
  validEscapeInputs,
} from './escape_time.js';

/** Evaluate a Julia point from z0 using the fixed parameter c. */
export function julia(zRe, zIm, cRe, cIm, maxIterations, escapeRadius = DEFAULT_ESCAPE_RADIUS) {
  if (!validEscapeInputs([zRe, zIm, cRe, cIm], maxIterations, escapeRadius)) return invalidResult();

  const escapeRadiusSquared = escapeRadius * escapeRadius;
  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const nextRe = zRe * zRe - zIm * zIm + cRe;
    const nextIm = 2 * zRe * zIm + cIm;
    if (!Number.isFinite(nextRe) || !Number.isFinite(nextIm)) return invalidResult(iteration + 1);

    zRe = nextRe;
    zIm = nextIm;
    const magnitudeSquared = zRe * zRe + zIm * zIm;
    if (!Number.isFinite(magnitudeSquared)) return invalidResult(iteration + 1);
    if (magnitudeSquared > escapeRadiusSquared) return escapedResult(iteration + 1, magnitudeSquared);
  }
  return boundedResult(maxIterations);
}

export { DEFAULT_ESCAPE_RADIUS };
