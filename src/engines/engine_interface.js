import { EngineError, validateCapabilities, validateRenderRequest } from './render_contract.js';

/** Base class for compute engines. Concrete engines implement the asynchronous lifecycle. */
export class EngineInterface {
  async initialize() {
    throw new EngineError('Engine.initialize() is not implemented.', { code: 'NOT_IMPLEMENTED' });
  }

  async render(_request, _callbacks = {}) {
    throw new EngineError('Engine.render() is not implemented.', { code: 'NOT_IMPLEMENTED' });
  }

  async cancel(_renderId) {
    throw new EngineError('Engine.cancel() is not implemented.', { code: 'NOT_IMPLEMENTED' });
  }

  getCapabilities() {
    throw new EngineError('Engine.getCapabilities() is not implemented.', { code: 'NOT_IMPLEMENTED' });
  }

  async dispose() {
    throw new EngineError('Engine.dispose() is not implemented.', { code: 'NOT_IMPLEMENTED' });
  }
}

export { EngineError, validateCapabilities, validateRenderRequest };
