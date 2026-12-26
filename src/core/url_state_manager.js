const PARAMETER_NAMES = {
  fractal: 'fractal',
  centerRe: 'centerRe',
  centerIm: 'centerIm',
  verticalSpan: 'verticalSpan',
  maxIterations: 'maxIterations',
  escapeRadius: 'escapeRadius',
  palette: 'palette',
  parameters: 'parameters',
};

function parseNumber(value, name) {
  if (value === '' || value === null) {
    throw new RangeError(`URL parameter "${name}" must be a finite number.`);
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new RangeError(`URL parameter "${name}" must be a finite number.`);
  }
  return number;
}

function serializeNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`"${name}" must be a finite number.`);
  }
  return Object.is(value, -0) ? '-0' : String(value);
}

function parseParameters(value) {
  let parameters;
  try {
    parameters = JSON.parse(value);
  } catch {
    throw new SyntaxError('URL parameter "parameters" must contain valid JSON.');
  }
  if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) {
    throw new TypeError('URL parameter "parameters" must be a JSON object.');
  }
  return parameters;
}

/** Synchronizes the application configuration with the browser URL. */
export class URLStateManager {
  #stateManager;
  #location;
  #history;
  #unsubscribe;
  #initialized = false;

  constructor({ stateManager, location = globalThis.location, history = globalThis.history } = {}) {
    if (!stateManager || typeof stateManager.getConfig !== 'function' || typeof stateManager.replace !== 'function') {
      throw new TypeError('URLStateManager requires a compatible StateManager.');
    }
    this.#stateManager = stateManager;
    this.#location = location;
    this.#history = history;
  }

  initialize() {
    if (this.#initialized) return this;
    if (!this.#location) return this;

    const config = this.deserialize(this.#getSearch());
    if (config) this.#stateManager.replace(config);
    this.#write(this.#stateManager.getConfig());
    this.#unsubscribe = this.#stateManager.subscribe((next) => this.#write(next));
    this.#initialized = true;
    return this;
  }

  dispose() {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#initialized = false;
  }

  serialize(config) {
    if (!config || typeof config !== 'object') throw new TypeError('Configuration must be an object.');
    const params = new URLSearchParams();
    const fractal = config.fractal;
    const viewport = config.viewport;
    const palette = config.palette;

    if (fractal?.fractalId !== undefined) params.set(PARAMETER_NAMES.fractal, String(fractal.fractalId));
    if (viewport?.centerRe !== undefined) {
      params.set(PARAMETER_NAMES.centerRe, serializeNumber(viewport.centerRe, 'viewport.centerRe'));
    }
    if (viewport?.centerIm !== undefined) {
      params.set(PARAMETER_NAMES.centerIm, serializeNumber(viewport.centerIm, 'viewport.centerIm'));
    }
    if (viewport?.verticalSpan !== undefined) {
      params.set(PARAMETER_NAMES.verticalSpan, serializeNumber(viewport.verticalSpan, 'viewport.verticalSpan'));
    }
    if (fractal?.maxIterations !== undefined) {
      params.set(PARAMETER_NAMES.maxIterations, serializeNumber(fractal.maxIterations, 'fractal.maxIterations'));
    }
    if (fractal?.escapeRadius !== undefined) {
      params.set(PARAMETER_NAMES.escapeRadius, serializeNumber(fractal.escapeRadius, 'fractal.escapeRadius'));
    }
    if (palette?.name !== undefined) params.set(PARAMETER_NAMES.palette, String(palette.name));
    if (fractal?.parameters !== undefined) {
      params.set(PARAMETER_NAMES.parameters, JSON.stringify(fractal.parameters));
    }
    return params.toString();
  }

  deserialize(search = '') {
    const params = new URLSearchParams(search);
    const config = {};
    let hasState = false;

    if (params.has(PARAMETER_NAMES.fractal)) {
      config.fractal ??= {};
      config.fractal.fractalId = params.get(PARAMETER_NAMES.fractal);
      hasState = true;
    }
    if (params.has(PARAMETER_NAMES.maxIterations)) {
      config.fractal ??= {};
      config.fractal.maxIterations = parseNumber(params.get(PARAMETER_NAMES.maxIterations), PARAMETER_NAMES.maxIterations);
      hasState = true;
    }
    if (params.has(PARAMETER_NAMES.escapeRadius)) {
      config.fractal ??= {};
      config.fractal.escapeRadius = parseNumber(params.get(PARAMETER_NAMES.escapeRadius), PARAMETER_NAMES.escapeRadius);
      hasState = true;
    }
    if (params.has(PARAMETER_NAMES.parameters)) {
      config.fractal ??= {};
      config.fractal.parameters = parseParameters(params.get(PARAMETER_NAMES.parameters));
      hasState = true;
    }
    if (params.has(PARAMETER_NAMES.palette)) {
      config.palette = { name: params.get(PARAMETER_NAMES.palette) };
      hasState = true;
    }

    const viewportNames = [
      [PARAMETER_NAMES.centerRe, 'centerRe'],
      [PARAMETER_NAMES.centerIm, 'centerIm'],
      [PARAMETER_NAMES.verticalSpan, 'verticalSpan'],
    ];
    for (const [parameter, key] of viewportNames) {
      if (!params.has(parameter)) continue;
      config.viewport ??= {};
      config.viewport[key] = parseNumber(params.get(parameter), parameter);
      hasState = true;
    }

    return hasState ? config : null;
  }

  #getSearch() {
    if (typeof this.#location.search === 'string') return this.#location.search;
    if (typeof this.#location.href === 'string') return new URL(this.#location.href).search;
    return '';
  }

  #write(config) {
    if (!this.#history || typeof this.#history.replaceState !== 'function') {
      throw new TypeError('URLStateManager requires History.replaceState.');
    }
    const url = this.#location.href
      ? new URL(this.#location.href)
      : new URL(this.#location.pathname || '/', this.#location.origin || 'http://localhost');
    url.search = this.serialize(config);
    this.#history.replaceState(this.#history.state, '', url.toString());
  }
}
