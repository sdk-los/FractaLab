import { EngineError } from '../engine_interface.js';

/** Tracks WebGL resources so they can be released together. */
export class WebGLResourceManager {
  #gl;
  #resources = new Map();

  constructor(gl) {
    if (!gl) throw new TypeError('gl is required.');
    this.#gl = gl;
  }

  createBuffer() {
    return this.#create('buffer', () => this.#gl.createBuffer(), (resource) => this.#gl.deleteBuffer(resource));
  }

  createVertexArray() {
    return this.#create('vertexArray', () => this.#gl.createVertexArray(), (resource) => this.#gl.deleteVertexArray(resource));
  }

  createTexture() {
    return this.#create('texture', () => this.#gl.createTexture(), (resource) => this.#gl.deleteTexture(resource));
  }

  createFramebuffer() {
    return this.#create('framebuffer', () => this.#gl.createFramebuffer(), (resource) => this.#gl.deleteFramebuffer(resource));
  }

  createRenderbuffer() {
    return this.#create('renderbuffer', () => this.#gl.createRenderbuffer(), (resource) => this.#gl.deleteRenderbuffer(resource));
  }

  clear() {
    this.#resources.clear();
  }

  dispose() {
    for (const [resource, deleteResource] of this.#resources) {
      deleteResource(resource);
    }
    this.clear();
  }

  #create(kind, factory, deleteResource) {
    let resource;
    try {
      resource = factory();
    } catch (cause) {
      throw new EngineError(`Unable to create WebGL ${kind}.`, { code: 'RESOURCE_CREATE_FAILED', engineId: 'webgl2', cause });
    }
    if (!resource) throw new EngineError(`Unable to create WebGL ${kind}.`, { code: 'RESOURCE_CREATE_FAILED', engineId: 'webgl2' });
    this.#resources.set(resource, deleteResource);
    return resource;
  }
}
