import { describe, expect, it, vi } from 'vitest';
import { IndexedDBAdapter } from '../src/storage/indexed_db.js';

function createRequest(result, transaction) {
  const request = { result };
  queueMicrotask(() => {
    request.onsuccess?.();
    transaction?.complete();
  });
  return request;
}

function createFakeIndexedDB() {
  const values = new Map();
  const stores = new Set();
  const store = {
    get(key) {
      return createRequest(values.get(key) ?? null, transaction);
    },
    put(record) {
      values.set(record.key, record);
      return createRequest(undefined, transaction);
    },
    delete(key) {
      values.delete(key);
      return createRequest(undefined, transaction);
    },
    clear() {
      values.clear();
      return createRequest(undefined, transaction);
    },
    getAllKeys() {
      return createRequest([...values.keys()], transaction);
    },
  };
  const transaction = {
    objectStore: () => store,
    complete() {
      queueMicrotask(() => this.oncomplete?.());
    },
  };
  const database = {
    objectStoreNames: {
      contains(name) {
        return stores.has(name);
      },
    },
    createObjectStore(name) {
      stores.add(name);
    },
    transaction() {
      return transaction;
    },
    close: vi.fn(),
  };
  return {
    open(name, version) {
      const request = {};
      queueMicrotask(() => {
        request.result = database;
        request.transaction = transaction;
        request.onupgradeneeded?.({ oldVersion: 0, newVersion: version });
        request.onsuccess?.();
      });
      return request;
    },
    deleteDatabase: vi.fn(),
  };
}

describe('IndexedDBAdapter', () => {
  it('runs migrations and supports CRUD operations', async () => {
    const indexedDB = createFakeIndexedDB();
    const migrate = vi.fn();
    const adapter = new IndexedDBAdapter({ indexedDB, migrations: [{ version: 1, migrate }] });

    await adapter.write('preset', { name: 'Test' });
    expect(await adapter.read('preset')).toEqual({ name: 'Test' });
    expect(migrate).toHaveBeenCalledOnce();

    await adapter.remove('preset');
    expect(await adapter.read('preset')).toBeNull();
  });

  it('reports unavailable IndexedDB with a storage error code', async () => {
    const adapter = new IndexedDBAdapter({ indexedDB: null });

    await expect(adapter.read('preset')).rejects.toMatchObject({ code: 'unavailable' });
  });
});
