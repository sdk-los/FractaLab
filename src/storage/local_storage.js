export class StorageError extends Error {
  constructor(message, code, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'StorageError';
    this.code = code;
  }
}

/** Small JSON storage adapter for browser LocalStorage. */
export class LocalStorageAdapter {
  #storage;
  #namespace;

  constructor({ storage = globalThis.localStorage, namespace = 'fracta-lab' } = {}) {
    this.#storage = storage;
    this.#namespace = namespace;
  }

  read(key) {
    this.#assertStorage();
    let raw;
    try {
      raw = this.#storage.getItem(this.#key(key));
    } catch (error) {
      throw new StorageError('LocalStorage is unavailable.', 'unavailable', error);
    }
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch (error) {
      throw new StorageError(`Stored value "${key}" contains invalid JSON.`, 'invalid-json', error);
    }
  }

  write(key, value) {
    this.#assertStorage();
    let serialized;
    try {
      serialized = JSON.stringify(value);
    } catch (error) {
      throw new StorageError(`Stored value "${key}" cannot be serialized.`, 'serialization', error);
    }
    try {
      this.#storage.setItem(this.#key(key), serialized);
    } catch (error) {
      throw new StorageError(`Stored value "${key}" cannot be written.`, 'write', error);
    }
  }

  remove(key) {
    this.#assertStorage();
    try {
      this.#storage.removeItem(this.#key(key));
    } catch (error) {
      throw new StorageError(`Stored value "${key}" cannot be removed.`, 'remove', error);
    }
  }

  #assertStorage() {
    if (!this.#storage || typeof this.#storage.getItem !== 'function'
      || typeof this.#storage.setItem !== 'function'
      || typeof this.#storage.removeItem !== 'function') {
      throw new StorageError('LocalStorage is unavailable.', 'unavailable');
    }
  }

  #key(key) {
    if (typeof key !== 'string' || key.length === 0) {
      throw new TypeError('Storage key must be a non-empty string.');
    }
    return `${this.#namespace}:${key}`;
  }
}

export { LocalStorageAdapter as LocalStorage };
