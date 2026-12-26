const ACTIVE_STATES = new Set(['initialized', 'started']);

/** Coordinates application state and cleanup callbacks. */
export class Lifecycle {
  #state = 'created';
  #cleanups = [];
  #disposePromise;

  get state() {
    return this.#state;
  }

  initialize() {
    if (this.#state === 'initialized' || this.#state === 'started') return;
    if (this.#state !== 'created') {
      throw new Error(`Cannot initialize application from state "${this.#state}".`);
    }
    this.#state = 'initialized';
  }

  start() {
    if (this.#state === 'started') return;
    if (this.#state !== 'initialized') {
      throw new Error(`Cannot start application from state "${this.#state}".`);
    }
    this.#state = 'started';
  }

  /** Register a cleanup callback; cleanups run in reverse registration order. */
  addCleanup(cleanup) {
    if (typeof cleanup !== 'function') {
      throw new TypeError('Cleanup must be a function.');
    }
    if (!ACTIVE_STATES.has(this.#state)) {
      throw new Error(`Cannot register cleanup in state "${this.#state}".`);
    }

    const entry = { cleanup, active: true };
    this.#cleanups.push(entry);
    return () => {
      entry.active = false;
    };
  }

  dispose() {
    if (this.#disposePromise) return this.#disposePromise;
    if (this.#state === 'disposed') return Promise.resolve();

    this.#state = 'disposing';
    this.#disposePromise = (async () => {
      const errors = [];
      for (const entry of this.#cleanups.reverse()) {
        if (!entry.active) continue;
        try {
          await entry.cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
      this.#cleanups = [];
      this.#state = 'disposed';
      if (errors.length) {
        throw new AggregateError(errors, 'One or more application cleanup tasks failed.');
      }
    })();
    return this.#disposePromise;
  }
}
