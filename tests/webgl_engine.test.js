import { describe, expect, it } from 'vitest';
import { WebGL2Engine } from '../src/engines/webgl/webgl_engine.js';

class FakeWebGL2 {
  VERSION = 1;
  MAX_TEXTURE_SIZE = 2;
  MAX_VIEWPORT_DIMS = 3;
  VERTEX_SHADER = 4;
  FRAGMENT_SHADER = 5;
  COMPILE_STATUS = 6;
  LINK_STATUS = 7;
  ARRAY_BUFFER = 8;
  STATIC_DRAW = 9;
  FLOAT = 10;
  shaders = [];
  programs = [];
  buffers = [];
  vertexArrays = [];
  deleted = [];

  getParameter(parameter) {
    if (parameter === this.VERSION) return 'WebGL 2.0';
    if (parameter === this.MAX_TEXTURE_SIZE) return 4096;
    if (parameter === this.MAX_VIEWPORT_DIMS) return new Int32Array([2048, 1024]);
    return null;
  }

  getExtension() {
    return {};
  }

  createShader(type) {
    const shader = { type };
    this.shaders.push(shader);
    return shader;
  }

  shaderSource() {}
  compileShader() {}
  getShaderParameter() { return true; }
  getShaderInfoLog() { return ''; }
  createProgram() {
    const program = {};
    this.programs.push(program);
    return program;
  }

  attachShader() {}
  linkProgram() {}
  getProgramParameter() { return true; }
  getProgramInfoLog() { return ''; }
  deleteShader(shader) { this.deleted.push(shader); }
  deleteProgram(program) { this.deleted.push(program); }
  createBuffer() {
    const buffer = {};
    this.buffers.push(buffer);
    return buffer;
  }

  deleteBuffer(buffer) { this.deleted.push(buffer); }
  createVertexArray() {
    const vertexArray = {};
    this.vertexArrays.push(vertexArray);
    return vertexArray;
  }

  deleteVertexArray(vertexArray) { this.deleted.push(vertexArray); }
  bindVertexArray() {}
  bindBuffer() {}
  bufferData() {}
  getAttribLocation() { return 0; }
  enableVertexAttribArray() {}
  vertexAttribPointer() {}
  createTexture() { return {}; }
  deleteTexture() {}
  createFramebuffer() { return {}; }
  deleteFramebuffer() {}
  createRenderbuffer() { return {}; }
  deleteRenderbuffer() {}
}

class FakeCanvas {
  listeners = new Map();
  context;

  constructor(context) {
    this.context = context;
  }

  getContext(type) {
    return type === 'webgl2' ? this.context : null;
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  removeEventListener(type, listener) {
    if (this.listeners.get(type) === listener) this.listeners.delete(type);
  }

  dispatch(type) {
    this.listeners.get(type)?.({ preventDefault() {} });
  }
}

describe('WebGL2 engine initialization', () => {
  it('creates a context, resources and reports device limits', async () => {
    const gl = new FakeWebGL2();
    const canvas = new FakeCanvas(gl);
    const engine = new WebGL2Engine({ canvas });

    await engine.initialize();

    expect(engine.getCapabilities()).toMatchObject({
      id: 'webgl2',
      available: true,
      limits: { maxWidth: 2048, maxHeight: 1024, maxPixels: 2_097_152, maxIterations: 10_000 },
    });
    expect(gl.shaders).toHaveLength(2);
    expect(gl.programs).toHaveLength(1);
    expect(gl.buffers).toHaveLength(1);
    expect(gl.vertexArrays).toHaveLength(1);
    await engine.dispose();
    expect(gl.deleted).toHaveLength(5);
  });

  it('reports context loss and recreates resources after restoration', async () => {
    const gl = new FakeWebGL2();
    const canvas = new FakeCanvas(gl);
    const engine = new WebGL2Engine({ canvas });
    await engine.initialize();

    canvas.dispatch('webglcontextlost');
    expect(engine.getCapabilities().available).toBe(false);

    canvas.dispatch('webglcontextrestored');
    await Promise.resolve();
    await Promise.resolve();
    expect(engine.getCapabilities().available).toBe(true);
    expect(gl.programs).toHaveLength(2);
    expect(gl.buffers).toHaveLength(2);
    await engine.dispose();
  });

  it('fails clearly when WebGL2 is unavailable', async () => {
    const engine = new WebGL2Engine({ canvas: new FakeCanvas(null) });
    await expect(engine.initialize()).rejects.toMatchObject({ code: 'CONTEXT_UNAVAILABLE', engineId: 'webgl2' });
    expect(engine.getCapabilities().available).toBe(false);
  });
});
