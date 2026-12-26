import { invalidResult, validEscapeInputs } from './escape_time.js';

export const DEFAULT_NEWTON_EPSILON = 1e-6;
export const DEFAULT_NEWTON_SINGULARITY_THRESHOLD = 1e-20;

const ROOTS = [
  [1, 0],
  [-0.5, Math.sqrt(3) / 2],
  [-0.5, -Math.sqrt(3) / 2],
];

function newtonResult(iteration, status, root = -1, residual = null) {
  return { iteration, status, smoothIteration: null, root, residual };
}

function nearestRoot(zRe, zIm, epsilonSquared) {
  for (let root = 0; root < ROOTS.length; root += 1) {
    const dx = zRe - ROOTS[root][0];
    const dy = zIm - ROOTS[root][1];
    if (dx * dx + dy * dy <= epsilonSquared) return root;
  }
  return -1;
}

/** Evaluate a Newton fractal point for f(z) = z^3 - 1. */
export function newton(
  zRe,
  zIm,
  maxIterations,
  epsilon = DEFAULT_NEWTON_EPSILON,
  singularityThreshold = DEFAULT_NEWTON_SINGULARITY_THRESHOLD,
) {
  if (!validEscapeInputs([zRe, zIm], maxIterations, 1)
      || typeof epsilon !== 'number' || !Number.isFinite(epsilon) || epsilon <= 0
      || typeof singularityThreshold !== 'number'
      || !Number.isFinite(singularityThreshold) || singularityThreshold <= 0) {
    return invalidResult();
  }

  const epsilonSquared = epsilon * epsilon;
  if (!Number.isFinite(epsilonSquared) || epsilonSquared === 0) return invalidResult();

  for (let iteration = 0; iteration <= maxIterations; iteration += 1) {
    const root = nearestRoot(zRe, zIm, epsilonSquared);
    if (root >= 0) {
      const z2Re = zRe * zRe - zIm * zIm;
      const z2Im = 2 * zRe * zIm;
      const fRe = z2Re * zRe - z2Im * zIm - 1;
      const fIm = z2Re * zIm + z2Im * zRe;
      const residual = Math.hypot(fRe, fIm);
      if (!Number.isFinite(residual)) return invalidResult(iteration);
      return newtonResult(iteration, 'converged', root, residual);
    }
    if (iteration === maxIterations) break;

    const z2Re = zRe * zRe - zIm * zIm;
    const z2Im = 2 * zRe * zIm;
    const z3Re = z2Re * zRe - z2Im * zIm;
    const z3Im = z2Re * zIm + z2Im * zRe;
    const fRe = z3Re - 1;
    const fIm = z3Im;
    const derivativeRe = 3 * z2Re;
    const derivativeIm = 3 * z2Im;
    const denominator = derivativeRe * derivativeRe + derivativeIm * derivativeIm;

    if (![z2Re, z2Im, z3Re, z3Im, fRe, fIm, derivativeRe, derivativeIm, denominator]
      .every(Number.isFinite)) return invalidResult(iteration);
    if (denominator < singularityThreshold) return newtonResult(iteration, 'singular');

    const quotientRe = (fRe * derivativeRe + fIm * derivativeIm) / denominator;
    const quotientIm = (fIm * derivativeRe - fRe * derivativeIm) / denominator;
    const nextRe = zRe - quotientRe;
    const nextIm = zIm - quotientIm;
    if (![quotientRe, quotientIm, nextRe, nextIm].every(Number.isFinite)) {
      return invalidResult(iteration + 1);
    }
    zRe = nextRe;
    zIm = nextIm;
  }

  return newtonResult(maxIterations, 'not_converged');
}

export const NEWTON_ROOTS = Object.freeze(ROOTS.map(([re, im]) => Object.freeze({ re, im })));
