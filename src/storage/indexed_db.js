import { StorageError } from './local_storage.js';

export const INDEXED_DB_DATABASE_NAME = 'fracta-lab';
export const INDEXED_DB_DATABASE_VERSION = 1;
export const INDEXED_DB_STORE_NAME = 'data';
export const INDEXED_DB_REFERENCE_ORBITS_STORE = 'referenceOrbits';

function assertStoreName(value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError('IndexedDB store name must be a non-empty string.');
  }
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

/** Async IndexedDB adapter with versioned schema and CRUD operations. */
export class IndexedDBAdapter {
  #indexedDB;
  #databaseName;
  #databaseVersion;
  #storeName;
  #migrations;
  #database;

  constructor({
    indexedDB = globalThis.indexedDB,
    databaseName = INDEXED_DB_DATABASE_NAME,
    databaseVersion,
    version,
    storeName = INDEXED_DB_STORE_NAME,
    migrations = [],
  } = {}) {
    if (typeof databaseName !== 'string' || databaseName.length === 0) {
      throw new TypeError('IndexedDB database name must be a non-empty string.');
    }
    const migrationsList = Array.isArray(migrations) ? migrations : null;
    if (!migrationsList) throw new TypeError('migrations must be an array.');
    const highestMigration = migrationsList.reduce(
      (highest, migration) => Math.max(highest, migration?.version ?? 0),
      0,
    );
    const resolvedVersion = databaseVersion ?? version ?? Math.max(
      INDEXED_DB_DATABASE_VERSION,
      highestMigration,
    );
    if (!Number.isInteger(resolvedVersion) || resolvedVersion < 1) {
      throw new TypeError('IndexedDB database version must be a positive integer.');
    }
    assertStoreName(storeName);
    this.#indexedDB = indexedDB;
    this.#databaseName = databaseName;
    this.#databaseVersion = resolvedVersion;
    this.#storeName = storeName;
    this.#migrations = migrationsList.map((migration) => {
      if (!migration || !Number.isInteger(migration.version)
        || migration.version < 1 || typeof migration.migrate !== 'function') {
        throw new TypeError('Each migration requires a positive version and migrate function.');
      }
      return migration;
    }).sort((left, right) => left.version - right.version);
  }

  get isAsync() {
    return true;
  }

  async open() {
    if (!this.#indexedDB || typeof this.#indexedDB.open !== 'function') {
      throw new StorageError('IndexedDB is unavailable.', 'unavailable');
    }
    if (this.#database) return this.#database;

    let request;
    try {
      request = this.#indexedDB.open(this.#databaseName, this.#databaseVersion);
    } catch (error) {
      throw new StorageError('IndexedDB database could not be opened.', 'open', error);
    }

    this.#database = await new Promise((resolve, reject) => {
      request.onupgradeneeded = (event) => {
        try {
          const database = request.result;
          const transaction = request.transaction;
          const oldVersion = event.oldVersion;
          const newVersion = event.newVersion ?? this.#databaseVersion;

          if (!database.objectStoreNames.contains(this.#storeName)) {
            database.createObjectStore(this.#storeName, { keyPath: 'key' });
          }
          if (!database.objectStoreNames.contains(INDEXED_DB_STORE_NAME)) {
            database.createObjectStore(INDEXED_DB_STORE_NAME, { keyPath: 'key' });
          }
          if (!database.objectStoreNames.contains(INDEXED_DB_REFERENCE_ORBITS_STORE)) {
            database.createObjectStore(INDEXED_DB_REFERENCE_ORBITS_STORE, { keyPath: 'key' });
          }
          for (const migration of this.#migrations) {
            if (migration.version > oldVersion && migration.version <= newVersion) {
              migration.migrate({ database, transaction, oldVersion, newVersion });
            }
          }
        } catch (error) {
          reject(new StorageError('IndexedDB schema migration failed.', 'migration', error));
        }
      };
      request.onerror = () => reject(new StorageError(
        'IndexedDB database could not be opened.',
        'open',
        request.error,
      ));
      request.onblocked = () => reject(new StorageError(
        'IndexedDB database upgrade is blocked by another connection.',
        'blocked',
      ));
      request.onsuccess = () => resolve(request.result);
    });
    return this.#database;
  }

  async read(key) {
    const result = await this.#run('readonly', (store) => requestResult(store.get(key)));
    return result ? result.value : null;
  }

  async write(key, value) {
    await this.#run('readwrite', (store) => requestResult(store.put({ key, value })));
  }

  async remove(key) {
    await this.#run('readwrite', (store) => requestResult(store.delete(key)));
  }

  async get(key) {
    return this.read(key);
  }

  async put(key, value) {
    return this.write(key, value);
  }

  async delete(key) {
    return this.remove(key);
  }

  async clear() {
    await this.#run('readwrite', (store) => requestResult(store.clear()));
  }

  async keys() {
    return this.#run('readonly', (store) => requestResult(store.getAllKeys()));
  }

  close() {
    this.#database?.close();
    this.#database = undefined;
  }

  async deleteDatabase() {
    this.close();
    if (!this.#indexedDB || typeof this.#indexedDB.deleteDatabase !== 'function') {
      throw new StorageError('IndexedDB is unavailable.', 'unavailable');
    }
    const request = this.#indexedDB.deleteDatabase(this.#databaseName);
    await new Promise((resolve, reject) => {
      request.onsuccess = resolve;
      request.onerror = () => reject(new StorageError(
        'IndexedDB database could not be deleted.',
        'delete',
        request.error,
      ));
      request.onblocked = () => reject(new StorageError(
        'IndexedDB database deletion is blocked by another connection.',
        'blocked',
      ));
    });
  }

  async #run(mode, operation) {
    let database;
    try {
      database = await this.open();
    } catch (error) {
      if (error instanceof StorageError) throw error;
      throw new StorageError('IndexedDB database could not be opened.', 'open', error);
    }

    let transaction;
    try {
      transaction = database.transaction(this.#storeName, mode);
      const store = transaction.objectStore(this.#storeName);
      const result = await operation(store);
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted.'));
      });
      return result;
    } catch (error) {
      if (error instanceof StorageError) throw error;
      throw new StorageError('IndexedDB operation failed.', 'operation', error);
    }
  }
}

export { IndexedDBAdapter as IndexedDB };
