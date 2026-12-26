function assertComplex(value, name) {
  if (!value || typeof value !== 'object' || !Number.isFinite(value.re) || !Number.isFinite(value.im)) {
    throw new TypeError(`${name} must have finite re and im numbers.`);
  }
}

export function complex(re = 0, im = 0) {
  if (!Number.isFinite(re) || !Number.isFinite(im)) throw new TypeError('Complex components must be finite numbers.');
  return { re, im };
}

export function add(a, b) {
  assertComplex(a, 'a');
  assertComplex(b, 'b');
  return { re: a.re + b.re, im: a.im + b.im };
}

export function subtract(a, b) {
  assertComplex(a, 'a');
  assertComplex(b, 'b');
  return { re: a.re - b.re, im: a.im - b.im };
}

export function multiply(a, b) {
  assertComplex(a, 'a');
  assertComplex(b, 'b');
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

export function magnitudeSquared(value) {
  assertComplex(value, 'value');
  return value.re * value.re + value.im * value.im;
}

export function square(value) {
  assertComplex(value, 'value');
  return { re: value.re * value.re - value.im * value.im, im: 2 * value.re * value.im };
}
