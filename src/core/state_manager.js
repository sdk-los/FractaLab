const DEFAULT_STATE = {
  schemaVersion: 1,
  fractal: {
    fractalId: 'mandelbrot',
    maxIterations: 500,
    escapeRadius: 2,
    parameters: {}
  },
  viewport: {
    centerRe: -0.5,
    centerIm: 0,
    verticalSpan: 3,
    aspectRatio: 1
  },
  renderer: {
    engine: 'auto',
    quality: 'high',
    renderScale: 1
  },
  palette: {
    name: 'classic',
    offset: 0,
    saturation: 1,
    brightness: 1,
    invert: false
  },
  precision: {
    mode: 'standard',
    deepZoom: false
  },
  interface: {
    theme: 'dark',
    showStats: true,
    panelCollapsed: false,
    wheelZoomEnabled: true,
    showCenterLines: true
  }
};

const ENUMS = {
  'fractal.fractalId': ['mandelbrot', 'julia', 'burning-ship', 'tricorn', 'multibrot', 'newton'],
  'renderer.engine': ['auto', 'cpu', 'webgl2', 'webgpu'],
  'renderer.quality': ['low', 'medium', 'high'],
  'palette.name': ['classic', 'fire', 'ice', 'electric', 'ocean', 'neon', 'sunset', 'monochrome', 'spectrum', 'ember'],
  'precision.mode': ['standard', 'double-double', 'perturbation'],
  'interface.theme': ['dark', 'light', 'system']
};

const RANGES = {
  'fractal.maxIterations': [1, 10000000],
  'fractal.escapeRadius': [Number.MIN_VALUE, 1e100],
  'viewport.centerRe': [-1e100, 1e100],
  'viewport.centerIm': [-1e100, 1e100],
  'viewport.verticalSpan': [Number.MIN_VALUE, 1e100],
  'viewport.aspectRatio': [Number.MIN_VALUE, 1e6],
  'renderer.renderScale': [0.1, 4],
  'palette.offset': [-1e9, 1e9],
  'palette.saturation': [0, 10],
  'palette.brightness': [0, 10]
};

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
  }
  return value;
}

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

function assertObject(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${path} must be an object.`);
  }
}

function cloneParameters(value, path) {
  if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError(`${path} must contain only finite numbers.`);
  if (Array.isArray(value)) return value.map((item, index) => cloneParameters(item, `${path}[${index}]`));
  if (value && typeof value === 'object') {
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
      throw new TypeError(`${path} must contain plain data objects.`);
    }
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneParameters(item, `${path}.${key}`)]));
  }
  if (value === null || ['string', 'boolean', 'number'].includes(typeof value)) return value;
  throw new TypeError(`${path} contains an unsupported value.`);
}

function validate(value, path, defaults) {
  if (path === 'fractal.parameters') {
    assertObject(value, path);
    return cloneParameters(value, path);
  }
  if (defaults && typeof defaults === 'object' && !Array.isArray(defaults)) {
    assertObject(value, path || 'state');
    const result = clone(defaults);
    for (const [key, item] of Object.entries(value)) {
      if (!(key in defaults)) throw new TypeError(`Unknown state field "${path ? `${path}.` : ''}${key}".`);
      result[key] = validate(item, path ? `${path}.${key}` : key, defaults[key]);
    }
    return result;
  }

  const allowed = ENUMS[path];
  if (allowed && !allowed.includes(value)) {
    throw new RangeError(`${path} must be one of: ${allowed.join(', ')}.`);
  }
  const range = RANGES[path];
  if (range && (typeof value !== 'number' || !Number.isFinite(value) || value < range[0] || value > range[1])) {
    throw new RangeError(`${path} must be a finite number between ${range[0]} and ${range[1]}.`);
  }
  if (typeof defaults === 'boolean' && typeof value !== 'boolean') {
    throw new TypeError(`${path} must be a boolean.`);
  }
  if (typeof defaults === 'string' && typeof value !== 'string') throw new TypeError(`${path} must be a string.`);
  return value;
}

/** Immutable single source of truth for application configuration. */
export class StateManager {
  #state;
  #version = 0;
  #listeners = new Set();

  constructor(initialState = {}) {
    this.#state = freeze(validate(initialState, '', DEFAULT_STATE));
  }

  get version() {
    return this.#version;
  }

  getState() {
    return this.#state;
  }

  getConfig() {
    return this.#state;
  }

  update(patch) {
    assertObject(patch, 'patch');
    const next = {};
    for (const [group, current] of Object.entries(this.#state)) {
      if (group === 'schemaVersion') {
        if (group in patch && patch[group] !== current) throw new RangeError('schemaVersion cannot be changed.');
        next[group] = current;
      } else if (group in patch) {
        assertObject(patch[group], group);
        next[group] = validate({ ...current, ...patch[group] }, group, DEFAULT_STATE[group]);
      } else {
        next[group] = current;
      }
    }
    for (const group of Object.keys(patch)) {
      if (!(group in this.#state)) throw new TypeError(`Unknown state group "${group}".`);
    }
    this.#commit(freeze(next));
    return this.#state;
  }

  replace(config) {
    const next = freeze(validate(config, '', DEFAULT_STATE));
    this.#commit(next);
    return this.#state;
  }

  subscribe(callback) {
    if (typeof callback !== 'function') throw new TypeError('Subscriber must be a function.');
    this.#listeners.add(callback);
    return () => this.unsubscribe(callback);
  }

  unsubscribe(callback) {
    return this.#listeners.delete(callback);
  }

  #commit(next) {
    if (next === this.#state) return;
    const previous = this.#state;
    this.#state = next;
    this.#version += 1;
    for (const listener of [...this.#listeners]) listener(this.#state, previous, this.#version);
  }
}

export const defaultState = freeze(clone(DEFAULT_STATE));
