import {
  DEFAULT_ESCAPE_RADIUS,
  boundedResult,
  escapedResult,
  invalidResult,
  validEscapeInputs,
} from './escape_time.js';

/** Evaluate one parameter point of the Burning Ship fractal. */
export function burningShip(cRe, cIm, maxIterations, escapeRadius = DEFAULT_ESCAPE_RADIUS) {
  if (!validEscapeInputs([cRe, cIm], maxIterations, escapeRadius)) return invalidResult();

  const escapeRadiusSquared = escapeRadius * escapeRadius;
  let zRe = 0;
  let zIm = 0;
  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const x = Math.abs(zRe);
    const y = Math.abs(zIm);
    const nextRe = x * x - y * y + cRe;
    const nextIm = 2 * x * y + cIm;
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
