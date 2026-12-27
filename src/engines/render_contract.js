const FRACTAL_IDS = new Set(['mandelbrot', 'julia', 'burning-ship', 'tricorn', 'multibrot', 'newton']);
const PRECISION_MODES = new Set(['standard', 'high', 'deep']);
const QUALITY_LEVELS = new Set(['low', 'normal', 'high']);
const ENGINE_IDS = new Set(['cpu', 'webgl2', 'webgpu']);

export const RENDER_FRAME_SCHEMA = 'fractal-field-v1';

function object(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${name} must be an object.`);
  return value;
}

function finite(value, name, { min = -Infinity, exclusiveMin = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value) || (exclusiveMin ? value <= min : value < min)) {
    throw new RangeError(`${name} must be a finite number${exclusiveMin ? ` greater than ${min}` : ` at least ${min}`}.`);
  }
  return value;
}

function plainData(value, name) {
  if (value === null || ['string', 'boolean'].includes(typeof value)) return value;
  if (typeof value === 'number') return finite(value, name);
  if (Array.isArray(value)) return value.map((item, index) => plainData(item, `${name}[${index}]`));
  object(value, name);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw new TypeError(`${name} must contain plain data.`);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plainData(item, `${name}.${key}`)]));
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

/** Monotonic render request identifiers, scoped to one application session. */
export class RenderIdGenerator {
  #current;

  constructor(startAt = 0) {
    if (!Number.isSafeInteger(startAt) || startAt < 0) throw new RangeError('startAt must be a non-negative safe integer.');
    this.#current = startAt;
  }

  next() {
    if (this.#current >= Number.MAX_SAFE_INTEGER) throw new RangeError('No render identifiers remain in this session.');
    this.#current += 1;
    return this.#current;
  }
}

/** Validate and copy a canonical engine request so callers cannot mutate it while rendering. */
export function validateRenderRequest(request) {
  object(request, 'request');
  if (!Number.isSafeInteger(request.renderId) || request.renderId <= 0) throw new RangeError('renderId must be a positive safe integer.');
  if (!FRACTAL_IDS.has(request.fractalId)) throw new RangeError(`Unsupported fractalId: ${request.fractalId}.`);

  const parameters = plainData(object(request.parameters, 'parameters'), 'parameters');
  const viewport = object(request.viewport, 'viewport');
  const precision = object(request.precision, 'precision');
  const quality = object(request.quality, 'quality');
  const target = object(request.target, 'target');
  if (!PRECISION_MODES.has(precision.mode)) throw new RangeError(`Unsupported precision mode: ${precision.mode}.`);
  if (!QUALITY_LEVELS.has(quality.level)) throw new RangeError(`Unsupported quality level: ${quality.level}.`);
  if (quality.progressive !== undefined && typeof quality.progressive !== 'boolean') throw new TypeError('quality.progressive must be a boolean.');
  if (!Number.isSafeInteger(target.width) || target.width < 1 || !Number.isSafeInteger(target.height) || target.height < 1) {
    throw new RangeError('target.width and target.height must be positive safe integers.');
  }
  const pixels = target.width * target.height;
  if (!Number.isSafeInteger(pixels)) throw new RangeError('Render target is too large.');

  return Object.freeze({
    renderId: request.renderId,
    fractalId: request.fractalId,
    parameters: deepFreeze(parameters),
    viewport: Object.freeze({
      centerRe: finite(viewport.centerRe, 'viewport.centerRe'),
      centerIm: finite(viewport.centerIm, 'viewport.centerIm'),
      verticalSpan: finite(viewport.verticalSpan, 'viewport.verticalSpan', { min: 0, exclusiveMin: true }),
      aspectRatio: finite(viewport.aspectRatio, 'viewport.aspectRatio', { min: 0, exclusiveMin: true }),
    }),
    precision: Object.freeze({ ...precision }),
    quality: Object.freeze({ ...quality }),
    target: Object.freeze({ width: target.width, height: target.height }),
  });
}

/** Validate a semantic CPU-style field frame. Engine-specific resources may be attached by engines. */
export function validateRenderFrame(frame, expectedRenderId) {
  object(frame, 'frame');
  if (frame.schema !== RENDER_FRAME_SCHEMA) throw new RangeError(`frame.schema must be "${RENDER_FRAME_SCHEMA}".`);
  if (!Number.isSafeInteger(frame.renderId) || frame.renderId <= 0 || (expectedRenderId !== undefined && frame.renderId !== expectedRenderId)) {
    throw new RangeError('frame.renderId is invalid or does not match the request.');
  }
  if (!Number.isSafeInteger(frame.width) || frame.width < 1 || !Number.isSafeInteger(frame.height) || frame.height < 1) {
    throw new RangeError('frame dimensions must be positive safe integers.');
  }
  const count = frame.width * frame.height;
  if (!Number.isSafeInteger(count)) throw new RangeError('Frame is too large.');
  object(frame.data, 'frame.data');
  for (const [name, Type] of [['iteration', Uint32Array], ['smoothIteration', Float32Array], ['status', Uint8Array], ['rootIndex', Uint8Array], ['distanceEstimate', Float32Array]]) {
    const values = frame.data[name];
    if (values !== undefined && (!(values instanceof Type) || values.length !== count)) {
      throw new TypeError(`frame.data.${name} must be a ${Type.name} with ${count} entries.`);
    }
  }
  if (!frame.data.iteration || !frame.data.status) throw new TypeError('frame.data.iteration and frame.data.status are required.');
  return frame;
}

export function validateCapabilities(value) {
  object(value, 'capabilities');
  if (!ENGINE_IDS.has(value.id)) throw new RangeError(`Unsupported engine id: ${value.id}.`);
  if (typeof value.available !== 'boolean') throw new TypeError('capabilities.available must be a boolean.');
  const capabilities = object(value.capabilities, 'capabilities.capabilities');
  const limits = value.limits === undefined ? {} : object(value.limits, 'capabilities.limits');
  for (const field of ['progressiveRendering', 'paletteRecoloring', 'highResolutionExport', 'deepZoom', 'distanceEstimation']) {
    if (capabilities[field] !== undefined && typeof capabilities[field] !== 'boolean') throw new TypeError(`capabilities.${field} must be a boolean.`);
  }
  if (capabilities.cancellation !== undefined && !['none', 'request', 'batch', 'immediate'].includes(capabilities.cancellation)) {
    throw new RangeError('capabilities.cancellation has an unsupported value.');
  }
  if (capabilities.precisionModes !== undefined) {
    if (!Array.isArray(capabilities.precisionModes)
        || capabilities.precisionModes.some((mode) => !['standard', 'high', 'deep'].includes(mode))) {
      throw new RangeError('capabilities.precisionModes has an unsupported value.');
    }
  }
  for (const field of ['maxWidth', 'maxHeight', 'maxPixels', 'maxIterations']) {
    if (limits[field] !== undefined && (!Number.isSafeInteger(limits[field]) || limits[field] < 1)) throw new RangeError(`capabilities.limits.${field} must be a positive safe integer.`);
  }
  const normalizedCapabilities = {
    ...capabilities,
    precisionModes: Object.freeze(capabilities.precisionModes ? [...capabilities.precisionModes] : ['standard']),
  };
  return Object.freeze({ id: value.id, available: value.available, capabilities: Object.freeze(normalizedCapabilities), limits: Object.freeze({ ...limits }) });
}

/** Create an engine failure that preserves a stable machine-readable code and cause. */
export class EngineError extends Error {
  constructor(message, { code = 'ENGINE_ERROR', engineId, renderId, cause } = {}) {
    super(message, { cause });
    this.name = 'EngineError';
    this.code = code;
    if (engineId !== undefined) this.engineId = engineId;
    if (renderId !== undefined) this.renderId = renderId;
  }
}

export function createRenderResult(renderId, status, fields = {}) {
  if (!Number.isSafeInteger(renderId) || renderId <= 0) throw new RangeError('renderId must be a positive safe integer.');
  if (!['completed', 'cancelled', 'failed'].includes(status)) throw new RangeError(`Unsupported render status: ${status}.`);
  if (status === 'failed' && !(fields.error instanceof Error)) throw new TypeError('A failed render result requires an Error.');
  const duration = fields.duration ?? 0;
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 0) throw new RangeError('duration must be a finite non-negative number.');
  return Object.freeze({ renderId, status, duration, ...fields });
}
