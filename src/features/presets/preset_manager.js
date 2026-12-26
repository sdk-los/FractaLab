import { ConfigManager } from '../../core/config_manager.js';
import { StateManager } from '../../core/state_manager.js';
import { LocalStorageAdapter, StorageError } from '../../storage/local_storage.js';
import { StorageManager } from '../../storage/storage_manager.js';

export const PRESET_STORAGE_SCHEMA_VERSION = 1;
export const PRESET_STORAGE_KEY = 'presets';

export class PresetStorageError extends Error {
  constructor(message, code, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'PresetStorageError';
    this.code = code;
  }
}

const STANDARD_PRESETS = [
  {
    id: 'mandelbrot-classic',
    name: 'Mandelbrot — классический',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      fractal: { fractalId: 'mandelbrot', maxIterations: 500 },
      viewport: { centerRe: -0.5, centerIm: 0, verticalSpan: 3 },
      palette: { name: 'classic' },
    },
  },
  {
    id: 'julia-dream',
    name: 'Julia — Dream',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      fractal: {
        fractalId: 'julia',
        maxIterations: 800,
        parameters: { cRe: -0.8, cIm: 0.156 },
      },
      viewport: { centerRe: 0, centerIm: 0, verticalSpan: 3 },
      palette: { name: 'neon' },
    },
  },
  {
    id: 'burning-ship',
    name: 'Burning Ship',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      fractal: { fractalId: 'burning-ship', maxIterations: 800 },
      viewport: { centerRe: -0.5, centerIm: -0.5, verticalSpan: 3 },
      palette: { name: 'fire' },
    },
  },
  {
    id: 'seahorse-valley',
    name: 'Seahorse Valley',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      fractal: { fractalId: 'mandelbrot', maxIterations: 1500 },
      viewport: {
        centerRe: -0.743643887037151,
        centerIm: 0.13182590420533,
        verticalSpan: 0.005,
      },
      palette: { name: 'classic' },
    },
  },
];

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
  }
  return value;
}

function assertPlainObject(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new TypeError(`${name} must be a plain object.`);
  }
}

function assertName(value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError('Preset name must be a non-empty string.');
  }
}

function assertId(value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError('Preset id must be a non-empty string.');
  }
}

function createId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isPromise(value) {
  return value && typeof value.then === 'function';
}

function validateTimestamp(value, name) {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new TypeError(`${name} must be a valid ISO date string.`);
  }
}

/** Manages built-in and user presets with versioned LocalStorage persistence. */
export class PresetManager {
  #configManager;
  #stateManager;
  #storageManager;
  #storageKey;
  #standardPresets;
  #store = { schemaVersion: PRESET_STORAGE_SCHEMA_VERSION, customPresets: [], lastConfig: null };
  #unsubscribe;
  #initialized = false;
  #lastError;

  constructor({
    configManager,
    stateManager,
    storageManager,
    storage,
    storageKey = PRESET_STORAGE_KEY,
    standardPresets = STANDARD_PRESETS,
  } = {}) {
    this.#stateManager = stateManager
      ?? (configManager && typeof configManager.subscribe === 'function'
        ? configManager
        : (configManager ? undefined : new StateManager()));
    this.#configManager = configManager ?? new ConfigManager({ stateManager: this.#stateManager });
    if (!this.#configManager || typeof this.#configManager.validate !== 'function'
      || typeof this.#configManager.replace !== 'function'
      || typeof this.#configManager.getConfig !== 'function') {
      throw new TypeError('PresetManager requires a compatible ConfigManager.');
    }
    this.#storageManager = storageManager ?? new StorageManager({
      adapter: new LocalStorageAdapter({ storage }),
    });
    if (!this.#storageManager || typeof this.#storageManager.read !== 'function'
      || typeof this.#storageManager.write !== 'function') {
      throw new TypeError('PresetManager requires a compatible StorageManager.');
    }
    if (typeof storageKey !== 'string' || storageKey.length === 0) {
      throw new TypeError('storageKey must be a non-empty string.');
    }
    this.#storageKey = storageKey;
    this.#standardPresets = this.#validateStandardPresets(standardPresets);
  }

  get initialized() {
    return this.#initialized;
  }

  get lastError() {
    return this.#lastError;
  }

  initialize() {
    if (this.#initialized) return this;
    let stored;
    try {
      stored = this.#readStore();
    } catch (error) {
      if (!(error instanceof PresetStorageError)) throw error;
      this.#lastError = error;
      return this.#finishInitialize(this.#emptyStore(), true);
    }
    if (isPromise(stored)) {
      return stored.then((store) => this.#finishInitialize(store))
        .catch((error) => {
          if (!(error instanceof PresetStorageError)) throw error;
          this.#lastError = error;
          return this.#finishInitialize(this.#emptyStore(), true);
        });
    }
    this.#store = stored;
    this.#lastError = undefined;
    return this.#finishInitialize(this.#store);
  }

  dispose() {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#initialized = false;
  }

  getAllPresets() {
    return [...this.#standardPresets, ...this.#store.customPresets.map((preset) => clone(preset))];
  }

  getBuiltInPresets() {
    return this.#standardPresets.map((preset) => clone(preset));
  }

  getPreset(id) {
    assertId(id);
    const preset = this.#standardPresets.find((item) => item.id === id)
      ?? this.#store.customPresets.find((item) => item.id === id);
    return preset ? clone(preset) : null;
  }

  createPreset(name, config) {
    assertName(name);
    const now = new Date().toISOString();
    const preset = {
      id: createId(),
      name: name.trim(),
      createdAt: now,
      updatedAt: now,
      config: this.#validateConfig(config),
    };
    this.#store.customPresets.push(preset);
    let persist;
    try {
      persist = this.#persist();
    } catch (error) {
      this.#store.customPresets.pop();
      throw error;
    }
    if (isPromise(persist)) {
      return persist.then(() => clone(preset)).catch((error) => {
        this.#store.customPresets.pop();
        throw error;
      });
    }
    return clone(preset);
  }

  updatePreset(id, data) {
    assertId(id);
    assertPlainObject(data, 'Preset update');
    for (const key of Object.keys(data)) {
      if (!['name', 'config'].includes(key)) {
        throw new TypeError(`Unknown preset update field "${key}".`);
      }
    }
    const index = this.#store.customPresets.findIndex((preset) => preset.id === id);
    if (index === -1) {
      if (this.#standardPresets.some((preset) => preset.id === id)) {
        throw new RangeError('Built-in presets cannot be changed.');
      }
      throw new RangeError(`Preset "${id}" does not exist.`);
    }
    const current = this.#store.customPresets[index];
    const next = {
      ...current,
      updatedAt: new Date().toISOString(),
    };
    if ('name' in data) {
      assertName(data.name);
      next.name = data.name.trim();
    }
    if ('config' in data) next.config = this.#validateConfig(data.config);
    this.#store.customPresets[index] = next;
    let persist;
    try {
      persist = this.#persist();
    } catch (error) {
      this.#store.customPresets[index] = current;
      throw error;
    }
    if (isPromise(persist)) {
      return persist.then(() => clone(next)).catch((error) => {
        this.#store.customPresets[index] = current;
        throw error;
      });
    }
    return clone(next);
  }

  deletePreset(id) {
    assertId(id);
    if (this.#standardPresets.some((preset) => preset.id === id)) {
      throw new RangeError('Built-in presets cannot be deleted.');
    }
    const index = this.#store.customPresets.findIndex((preset) => preset.id === id);
    if (index === -1) throw new RangeError(`Preset "${id}" does not exist.`);
    const [removed] = this.#store.customPresets.splice(index, 1);
    let persist;
    try {
      persist = this.#persist();
    } catch (error) {
      this.#store.customPresets.splice(index, 0, removed);
      throw error;
    }
    if (isPromise(persist)) {
      return persist.then(() => clone(removed)).catch((error) => {
        this.#store.customPresets.splice(index, 0, removed);
        throw error;
      });
    }
    return clone(removed);
  }

  loadPreset(id) {
    const preset = this.getPreset(id);
    if (!preset) throw new RangeError(`Preset "${id}" does not exist.`);
    this.#configManager.replace(preset.config);
    const saved = this.#saveLastConfig(preset.config);
    if (isPromise(saved)) {
      return saved.then(() => this.#configManager.getConfig());
    }
    return this.#configManager.getConfig();
  }

  saveLastConfig(config = this.#configManager.getConfig()) {
    return this.#saveLastConfig(config);
  }

  restoreLastConfig() {
    if (!this.#store.lastConfig) return null;
    const config = this.#configManager.replace(this.#store.lastConfig.config);
    return clone(config);
  }

  getLastConfig() {
    return this.#store.lastConfig ? clone(this.#store.lastConfig.config) : null;
  }

  importPreset(payload) {
    let value = payload;
    if (typeof payload === 'string') {
      try {
        value = JSON.parse(payload);
      } catch (error) {
        throw new SyntaxError('Preset import must contain valid JSON.', { cause: error });
      }
    }
    assertPlainObject(value, 'Imported preset');
    if (value.schemaVersion !== undefined
      && value.schemaVersion !== PRESET_STORAGE_SCHEMA_VERSION) {
      throw new RangeError(`Unsupported preset schema version "${value.schemaVersion}".`);
    }
    const preset = value.preset ?? value;
    assertPlainObject(preset, 'Imported preset');
    const name = preset.name;
    const config = preset.config;
    return this.createPreset(name, config);
  }

  exportPreset(id) {
    const preset = this.getPreset(id);
    if (!preset) throw new RangeError(`Preset "${id}" does not exist.`);
    return JSON.stringify({
      schemaVersion: PRESET_STORAGE_SCHEMA_VERSION,
      preset,
    });
  }

  #validateStandardPresets(presets) {
    if (!Array.isArray(presets)) throw new TypeError('standardPresets must be an array.');
    const ids = new Set();
    return presets.map((preset) => {
      assertPlainObject(preset, 'Standard preset');
      assertId(preset.id);
      assertName(preset.name);
      validateTimestamp(preset.createdAt, 'createdAt');
      validateTimestamp(preset.updatedAt, 'updatedAt');
      if (ids.has(preset.id)) throw new TypeError(`Duplicate standard preset id "${preset.id}".`);
      ids.add(preset.id);
      return {
        id: preset.id,
        name: preset.name.trim(),
        builtIn: true,
        createdAt: preset.createdAt,
        updatedAt: preset.updatedAt,
        config: this.#validateConfig(preset.config),
      };
    });
  }

  #validateConfig(config) {
    assertPlainObject(config, 'Preset config');
    return clone(this.#configManager.validate(config));
  }

  #readStore() {
    try {
      const stored = this.#storageManager.read(this.#storageKey);
      if (isPromise(stored)) {
        return stored.then((value) => this.#validateStoreOrEmpty(value))
          .catch((error) => this.#wrapReadError(error));
      }
      return this.#validateStoreOrEmpty(stored);
    } catch (error) {
      return this.#wrapReadError(error);
    }
  }

  #validateStoreOrEmpty(stored) {
    if (stored === null) return this.#emptyStore();
    return this.#validateStore(stored);
  }

  #wrapReadError(error) {
    if (error instanceof StorageError) {
      throw new PresetStorageError(error.message, error.code, error);
    }
    throw error;
  }

  #validateStore(value) {
    try {
      assertPlainObject(value, 'Preset store');
      const version = value.schemaVersion ?? 0;
      if (!Number.isInteger(version) || version < 0 || version > PRESET_STORAGE_SCHEMA_VERSION) {
        throw new RangeError(`Unsupported preset storage schema version "${version}".`);
      }
      const customPresets = value.customPresets ?? value.presets ?? [];
      if (!Array.isArray(customPresets)) throw new TypeError('customPresets must be an array.');
      const ids = new Set();
      const validatedPresets = customPresets.map((preset) => {
        assertPlainObject(preset, 'Stored preset');
        assertId(preset.id);
        assertName(preset.name);
        validateTimestamp(preset.createdAt, 'createdAt');
        validateTimestamp(preset.updatedAt, 'updatedAt');
        if (ids.has(preset.id)) throw new TypeError(`Duplicate stored preset id "${preset.id}".`);
        ids.add(preset.id);
        if (this.#standardPresets.some((standard) => standard.id === preset.id)) {
          throw new TypeError(`Stored preset id "${preset.id}" conflicts with a built-in preset.`);
        }
        return {
          id: preset.id,
          name: preset.name.trim(),
          createdAt: preset.createdAt,
          updatedAt: preset.updatedAt,
          config: this.#validateConfig(preset.config),
        };
      });
      const lastConfig = value.lastConfig ?? null;
      let validatedLastConfig = null;
      if (lastConfig !== null) {
        assertPlainObject(lastConfig, 'Last config');
        validateTimestamp(lastConfig.savedAt, 'savedAt');
        validatedLastConfig = {
          savedAt: lastConfig.savedAt,
          config: this.#validateConfig(lastConfig.config),
        };
      }
      return {
        schemaVersion: PRESET_STORAGE_SCHEMA_VERSION,
        customPresets: validatedPresets,
        lastConfig: validatedLastConfig,
      };
    } catch (error) {
      if (error instanceof PresetStorageError) throw error;
      throw new PresetStorageError('Stored preset data is invalid.', 'invalid-data', error);
    }
  }

  #saveLastConfig(config, suppressErrors = false) {
    const validated = this.#validateConfig(config);
    const previous = this.#store.lastConfig;
    this.#store.lastConfig = {
      savedAt: new Date().toISOString(),
      config: validated,
    };
    let persist;
    try {
      persist = this.#persist();
    } catch (error) {
      this.#store.lastConfig = previous;
      if (suppressErrors) {
        this.#lastError ??= error;
        return null;
      }
      throw error;
    }
    if (isPromise(persist)) {
      return persist.then(() => clone(validated)).catch((error) => {
        this.#store.lastConfig = previous;
        if (suppressErrors) {
          this.#lastError ??= error;
          return null;
        }
        throw error;
      });
    }
    return clone(validated);
  }

  #autoSave(config) {
    try {
      const saved = this.#saveLastConfig(config);
      if (isPromise(saved)) saved.catch((error) => { this.#lastError = error; });
    } catch (error) {
      this.#lastError = error;
    }
  }

  #persist() {
    try {
      const persisted = this.#storageManager.write(this.#storageKey, this.#store);
      if (isPromise(persisted)) {
        return persisted.catch((error) => {
          if (error instanceof StorageError) {
            throw new PresetStorageError(error.message, error.code, error);
          }
          throw error;
        });
      }
      return persisted;
    } catch (error) {
      if (error instanceof StorageError) {
        throw new PresetStorageError(error.message, error.code, error);
      }
      throw error;
    }
  }

  #emptyStore() {
    return { schemaVersion: PRESET_STORAGE_SCHEMA_VERSION, customPresets: [], lastConfig: null };
  }

  #finishInitialize(store, preserveError = false) {
    this.#store = store;
    if (!preserveError) this.#lastError = undefined;
    let saved;
    if (this.#store.lastConfig) {
      this.#configManager.replace(this.#store.lastConfig.config);
    } else {
      saved = this.#saveLastConfig(this.#configManager.getConfig(), true);
    }
    if (isPromise(saved)) {
      return saved.then(() => {
        this.#subscribe();
        return this;
      });
    }
    this.#subscribe();
    return this;
  }

  #subscribe() {
    if (this.#stateManager && typeof this.#stateManager.subscribe === 'function') {
      this.#unsubscribe = this.#stateManager.subscribe((config) => this.#autoSave(config));
    }
    this.#initialized = true;
  }
}
