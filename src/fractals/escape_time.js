export const DEFAULT_ESCAPE_RADIUS = 2;

export function invalidResult(iteration = 0) {
  return { iteration, status: 'invalid', smoothIteration: null };
}

export function validEscapeInputs(values, maxIterations, escapeRadius) {
  return values.every((value) => typeof value === 'number' && Number.isFinite(value))
    && Number.isSafeInteger(maxIterations) && maxIterations >= 1
    && typeof escapeRadius === 'number' && Number.isFinite(escapeRadius) && escapeRadius > 0
    && Number.isFinite(escapeRadius * escapeRadius);
}

export function escapedResult(iteration, magnitudeSquared, degree = 2) {
  const logMagnitude = Math.log(Math.sqrt(magnitudeSquared));
  const smoothIteration = iteration + 1 - Math.log(logMagnitude) / Math.log(degree);
  if (!Number.isFinite(smoothIteration)) return invalidResult(iteration);
  return { iteration, status: 'escaped', smoothIteration };
}

export function boundedResult(maxIterations) {
  return { iteration: maxIterations, status: 'bounded', smoothIteration: null };
}
