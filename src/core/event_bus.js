/** Synchronous in-process event dispatcher. */
export class EventBus {
  #listeners = new Map();

  on(eventName, listener) {
    this.#assertEventName(eventName);
    if (typeof listener !== 'function') throw new TypeError('Event listener must be a function.');
    let listeners = this.#listeners.get(eventName);
    if (!listeners) this.#listeners.set(eventName, listeners = new Set());
    listeners.add(listener);
    return () => this.off(eventName, listener);
  }

  once(eventName, listener) {
    this.#assertEventName(eventName);
    if (typeof listener !== 'function') throw new TypeError('Event listener must be a function.');
    let unsubscribe;
    unsubscribe = this.on(eventName, (payload) => {
      unsubscribe();
      listener(payload);
    });
    return unsubscribe;
  }

  off(eventName, listener) {
    const listeners = this.#listeners.get(eventName);
    if (!listeners) return false;
    const removed = listeners.delete(listener);
    if (listeners.size === 0) this.#listeners.delete(eventName);
    return removed;
  }

  emit(eventName, payload) {
    this.#assertEventName(eventName);
    const listeners = this.#listeners.get(eventName);
    if (!listeners) return 0;
    for (const listener of [...listeners]) listener(payload);
    return listeners.size;
  }

  clear(eventName) {
    if (eventName === undefined) {
      const count = [...this.#listeners.values()].reduce((total, listeners) => total + listeners.size, 0);
      this.#listeners.clear();
      return count;
    }
    this.#assertEventName(eventName);
    const count = this.#listeners.get(eventName)?.size ?? 0;
    this.#listeners.delete(eventName);
    return count;
  }

  #assertEventName(eventName) {
    if (typeof eventName !== 'string' || eventName.trim() === '') throw new TypeError('Event name must be a non-empty string.');
  }
}

export function createEventBus() {
  return new EventBus();
}
