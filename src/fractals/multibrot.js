import { boundedResult, escapedResult, invalidResult, validEscapeInputs } from './escape_time.js';

export const MIN_MULTIBROT_DEGREE = 2;
export const MAX_MULTIBROT_DEGREE = 6;

/** Evaluate one parameter point of z(n + 1) = z(n)^degree + c. */
export function multibrot(cRe, cIm, maxIterations, degree = 2) {
  if (!validEscapeInputs([cRe, cIm], maxIterations, 1)
      || !Number.isSafeInteger(degree)
      || degree < MIN_MULTIBROT_DEGREE || degree > MAX_MULTIBROT_DEGREE) {
    return invalidResult();
  }

  // For R = max(2, |c| + 1), R^d - R > |c| for every supported d >= 2.
  const escapeRadius = degree === 2 ? 2 : Math.max(2, Math.hypot(cRe, cIm) + 1);
  const escapeRadiusSquared = escapeRadius * escapeRadius;
  if (!Number.isFinite(escapeRadiusSquared)) return invalidResult();

  let zRe = 0;
  let zIm = 0;
  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    let powerRe = zRe;
    let powerIm = zIm;
    for (let exponent = 1; exponent < degree; exponent += 1) {
      const nextPowerRe = powerRe * zRe - powerIm * zIm;
      const nextPowerIm = powerRe * zIm + powerIm * zRe;
      powerRe = nextPowerRe;
      powerIm = nextPowerIm;
    }

    const nextRe = powerRe + cRe;
    const nextIm = powerIm + cIm;
    if (!Number.isFinite(nextRe) || !Number.isFinite(nextIm)) return invalidResult(iteration + 1);

    zRe = nextRe;
    zIm = nextIm;
    const magnitudeSquared = zRe * zRe + zIm * zIm;
    if (!Number.isFinite(magnitudeSquared)) return invalidResult(iteration + 1);
    if (magnitudeSquared > escapeRadiusSquared) {
      return escapedResult(iteration + 1, magnitudeSquared, degree);
    }
  }
  return boundedResult(maxIterations);
}
