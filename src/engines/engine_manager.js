import { CpuEngine } from './cpu/cpu_engine.js';
import { WebGL2Engine } from './webgl/webgl_engine.js';
import { WebGPUEngine } from './webgpu/webgpu_engine.js';
import { EngineError, validateCapabilities } from './render_contract.js';

const ENGINE_IDS = new Set(['cpu', 'webgl2', 'webgpu']);
const AUTO_ENGINE_IDS = ['webgpu', 'webgl2', 'cpu'];
const FALLBACK_ERROR_CODES = new Set([
  'CONTEXT_UNAVAILABLE',
  'DEVICE_LOST',
  'ENGINE_NOT_READY',
  'WEBGL2_INIT_FAILED',
  'WEBGL2_RENDER_FAILED',
  'WEBGPU_UNAVAILABLE',
  'WEBGPU_RENDER_FAILED',
]);

function validateEngine(engine, id) {
  if (!engine || typeof engine.initialize !== 'function'
      || typeof engine.render !== 'function' || typeof engine.cancel !== 'function'
      || typeof engine.getCapabilities !== 'function' || typeof engine.dispose !== 'function') {
    throw new TypeError(`Engine "${id}" does not implement the engine interface.`);
  }
  return engine;
}

function unavailableCapabilities(id) {
  return validateCapabilities({ id, available: false, capabilities: {}, limits: {} });
}

/** Central registry and lifecycle coordinator for compute engines. */
export class EngineManager {
  #registrations = new Map();
  #instances = new Map();
  #capabilities = new Map();
  #errors = new Map();
  #currentId;
  #currentEngine;
  #initialized = false;
  #disposed = false;
  #canvasProvider;
  #paletteConfig;
  #paletteManager;
  #requestedId = 'auto';
  #requiredPrecision = 'standard';

  constructor({
    engines = {},
    registerBuiltIns = true,
    canvasProvider,
  } = {}) {
    if (canvasProvider !== undefined && typeof canvasProvider !== 'function') {
      throw new TypeError('canvasProvider must be a function.');
    }
    this.#canvasProvider = canvasProvider;

    if (registerBuiltIns) {
      this.registerEngine('cpu', () => new CpuEngine());
      this.registerEngine('webgl2', () => new WebGL2Engine({
        canvas: this.#canvasProvider?.(),
      }));
      this.registerEngine('webgpu', () => new WebGPUEngine());
    }
    for (const [id, engine] of Object.entries(engines)) this.registerEngine(id, engine);
  }

  get currentEngineId() {
    return this.#currentId;
  }

  get currentEngine() {
    return this.#currentEngine;
  }

  registerEngine(id, engineOrFactory) {
    if (!ENGINE_IDS.has(id)) throw new RangeError(`Unsupported engine id: ${id}.`);
    if (this.#registrations.has(id)) throw new Error(`Engine "${id}" is already registered.`);
    if (typeof engineOrFactory !== 'function' && (!engineOrFactory || typeof engineOrFactory !== 'object')) {
      throw new TypeError(`Engine "${id}" must be an engine instance or factory.`);
    }
    if (typeof engineOrFactory !== 'function') validateEngine(engineOrFactory, id);
    this.#registrations.set(id, engineOrFactory);
    return this;
  }

  async initialize() {
    if (this.#disposed) throw new EngineError('Cannot initialize a disposed engine manager.', {
      code: 'ENGINE_MANAGER_DISPOSED',
    });
    if (this.#initialized) return this;
    await this.detectCapabilities();
    await this.#selectEngine('auto');
    this.#initialized = true;
    return this;
  }

  async detectCapabilities() {
    if (this.#disposed) throw new EngineError('Cannot detect capabilities with a disposed engine manager.', {
      code: 'ENGINE_MANAGER_DISPOSED',
    });
    const entries = await Promise.all([...this.#registrations.keys()].map(async (id) => {
      try {
        const engine = await this.#getEngine(id);
        await engine.initialize();
        const capabilities = validateCapabilities(engine.getCapabilities());
        if (capabilities.id !== id) {
          throw new RangeError(`Engine "${id}" reported capabilities for "${capabilities.id}".`);
        }
        this.#capabilities.set(id, capabilities);
        this.#errors.delete(id);
        return [id, capabilities];
      } catch (cause) {
        const capabilities = unavailableCapabilities(id);
        this.#capabilities.set(id, capabilities);
        this.#errors.set(id, cause);
        return [id, capabilities];
      }
    }));
    return Object.freeze(Object.fromEntries(entries));
  }

  async selectEngine(id, options = {}) {
    if (!['auto', ...ENGINE_IDS].includes(id)) throw new RangeError(`Unsupported engine id: ${id}.`);
    if (id !== 'auto' && !this.#registrations.has(id)) throw new RangeError(`Engine "${id}" is not registered.`);
    if (this.#disposed) throw new EngineError('Cannot select an engine with a disposed engine manager.', {
      code: 'ENGINE_MANAGER_DISPOSED',
    });
    if (!this.#initialized) await this.initialize();
    const precisionMode = typeof options === 'string'
      ? options
      : options.precisionMode ?? options.requiredPrecision ?? 'standard';
    if (!['standard', 'high', 'deep'].includes(precisionMode)) {
      throw new RangeError(`Unsupported precision mode: ${precisionMode}.`);
    }
    this.#requestedId = id;
    return this.#selectEngine(id, precisionMode);
  }

  async #selectEngine(id, precisionMode = 'standard') {
    if (id === 'auto') {
      const selectedId = AUTO_ENGINE_IDS.find((candidate) => this.#isCompatible(candidate, precisionMode));
      if (!selectedId) {
        throw new EngineError(`No engine supports required precision "${precisionMode}".`, {
          code: 'ENGINE_INCOMPATIBLE',
        });
      }
      this.#requestedId = 'auto';
      this.#requiredPrecision = precisionMode;
      return this.#selectEngine(selectedId, precisionMode);
    }

    const capabilities = this.#capabilities.get(id);
    if (!capabilities?.available || !capabilities.capabilities.precisionModes.includes(precisionMode)) {
      const cause = this.#errors.get(id);
      throw new EngineError(`Engine "${id}" is unavailable for precision "${precisionMode}".`, {
        code: capabilities?.available ? 'ENGINE_INCOMPATIBLE' : 'ENGINE_UNAVAILABLE',
        engineId: id,
        cause,
      });
    }
    this.#requiredPrecision = precisionMode;
    if (this.#currentId === id) return this.#currentEngine;

    const engine = await this.#getEngine(id);
    this.#currentId = id;
    this.#currentEngine = engine;
    if (this.#paletteConfig !== undefined && typeof engine.setPalette === 'function') {
      engine.setPalette(this.#paletteConfig, this.#paletteManager);
    }
    return engine;
  }

  async render(request, callbacks = {}) {
    const precisionMode = request?.precision?.mode ?? this.#requiredPrecision;
    if (precisionMode !== this.#requiredPrecision) {
      await this.#selectEngine(this.#requestedId, precisionMode);
    }
    return this.#renderEngine(request, callbacks);
  }

  async cancel(renderId) {
    const engine = this.#requireCurrentEngine();
    return engine.cancel(renderId);
  }

  setPalette(config, paletteManager) {
    this.#paletteConfig = config;
    this.#paletteManager = paletteManager;
    if (this.#currentEngine && typeof this.#currentEngine.setPalette === 'function') {
      this.#currentEngine.setPalette(config, paletteManager);
    }
    return this;
  }

  getCurrentEngine() {
    return this.#currentEngine;
  }

  getCurrentEngineId() {
    return this.#currentId;
  }

  getRegisteredEngines() {
    return Object.freeze([...this.#registrations.keys()]);
  }

  getAvailableEngines() {
    return Object.freeze([...this.#capabilities.entries()]
      .filter(([, capabilities]) => capabilities.available)
      .map(([id]) => id));
  }

  getCapabilities(id) {
    if (id !== undefined) {
      if (!ENGINE_IDS.has(id)) throw new RangeError(`Unsupported engine id: ${id}.`);
      return this.#capabilities.get(id);
    }
    return Object.freeze(Object.fromEntries(this.#capabilities));
  }

  async dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    const results = await Promise.allSettled([...this.#instances.values()].map((engine) => engine.dispose()));
    const failure = results.find((result) => result.status === 'rejected');
    this.#currentEngine = undefined;
    this.#currentId = undefined;
    if (failure) throw failure.reason;
  }

  async #getEngine(id) {
    if (this.#instances.has(id)) return this.#instances.get(id);
    const registration = this.#registrations.get(id);
    if (!registration) throw new RangeError(`Engine "${id}" is not registered.`);
    const engine = typeof registration === 'function' ? registration() : registration;
    validateEngine(engine, id);
    this.#instances.set(id, engine);
    return engine;
  }

  async #renderFallback(request, callbacks, cause) {
    const currentId = this.#currentId;
    if (this.#requestedId !== 'auto' || currentId === 'cpu') throw cause;

    this.#markUnavailable(currentId, cause);
    const currentIndex = AUTO_ENGINE_IDS.indexOf(currentId);
    const fallbackId = AUTO_ENGINE_IDS.slice(currentIndex + 1)
      .find((id) => this.#isCompatible(id, this.#requiredPrecision));
    if (!fallbackId) throw cause;

    await this.#selectEngine(fallbackId, this.#requiredPrecision);
    return this.#renderEngine(request, callbacks);
  }

  async #renderEngine(request, callbacks) {
    const engine = this.#requireCurrentEngine();
    try {
      const result = await engine.render(request, callbacks);
      if (result?.status !== 'failed' || !this.#isFallbackError(result.error)) return result;
      return this.#renderFallback(request, callbacks, result.error);
    } catch (cause) {
      if (!this.#isFallbackError(cause)) throw cause;
      return this.#renderFallback(request, callbacks, cause);
    }
  }

  #markUnavailable(id, cause) {
    this.#capabilities.set(id, unavailableCapabilities(id));
    this.#errors.set(id, cause);
  }

  #isCompatible(id, precisionMode) {
    const capabilities = this.#capabilities.get(id);
    return capabilities?.available
      && capabilities.capabilities.precisionModes.includes(precisionMode);
  }

  #isFallbackError(error) {
    return error instanceof Error && FALLBACK_ERROR_CODES.has(error.code);
  }

  #requireCurrentEngine() {
    if (!this.#currentEngine) {
      throw new EngineError('No compute engine is currently selected.', {
        code: 'ENGINE_NOT_SELECTED',
      });
    }
    return this.#currentEngine;
  }
}
