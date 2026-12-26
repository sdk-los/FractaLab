import { StateManager, defaultState } from './state_manager.js';

/** Validates and applies application configuration through the shared state manager. */
export class ConfigManager {
  #stateManager;

  constructor({ stateManager = new StateManager() } = {}) {
    if (!stateManager || typeof stateManager.update !== 'function' || typeof stateManager.replace !== 'function') {
      throw new TypeError('ConfigManager requires a compatible StateManager.');
    }
    this.#stateManager = stateManager;
  }

  getDefaults() {
    return defaultState;
  }

  getConfig() {
    return this.#stateManager.getConfig();
  }

  validate(config) {
    return new StateManager(config).getConfig();
  }

  subscribe(callback) {
    return this.#stateManager.subscribe(callback);
  }

  update(patch) {
    return this.#stateManager.update(patch);
  }

  replace(config) {
    return this.#stateManager.replace(config);
  }
}

export { defaultState as defaultConfig };
