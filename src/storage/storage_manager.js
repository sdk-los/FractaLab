import { LocalStorageAdapter } from './local_storage.js';

/** Unified storage facade used by application features. */
export class StorageManager {
  #adapter;

  constructor({ adapter = new LocalStorageAdapter() } = {}) {
    if (!adapter || typeof adapter.read !== 'function'
      || typeof adapter.write !== 'function'
      || typeof adapter.remove !== 'function') {
      throw new TypeError('StorageManager requires a compatible storage adapter.');
    }
    this.#adapter = adapter;
  }

  get isAsync() {
    return this.#adapter.isAsync === true;
  }

  read(key) {
    return this.#adapter.read(key);
  }

  write(key, value) {
    return this.#adapter.write(key, value);
  }

  remove(key) {
    return this.#adapter.remove(key);
  }
}
