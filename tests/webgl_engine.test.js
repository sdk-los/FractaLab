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
  TRIANGLES = 11;
  TEXTURE_2D = 12;
  TEXTURE_WRAP_S = 13;
  TEXTURE_WRAP_T = 14;
  TEXTURE_MIN_FILTER = 15;
  TEXTURE_MAG_FILTER = 16;
  CLAMP_TO_EDGE = 17;
  NEAREST = 18;
  RGBA = 19;
  RGBA32F = 20;
  UNSIGNED_BYTE = 21;
  FRAMEBUFFER = 22;
  COLOR_ATTACHMENT0 = 23;
  FRAMEBUFFER_COMPLETE = 24;
  TEXTURE0 = 25;
  TEXTURE1 = 26;
  shaders = [];
  programs = [];
  buffers = [];
  vertexArrays = [];
  deleted = [];
  textures = [];
  framebuffers = [];
  textureUploads = [];
  framebufferAttachments = [];
  activeTextureUnit;
  boundTexture;
  usedPrograms = [];
  drawCount = 0;
  viewportArgs;
  uniforms = {};
  drawArgs;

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
  getUniformLocation(_program, name) { return name; }
  viewport(...args) { this.viewportArgs = args; }
  bindVertexArray() {}
  uniform2f(name, x, y) { this.uniforms[name] = [x, y]; }
  uniform1f(name, value) { this.uniforms[name] = value; }
  uniform1i(name, value) { this.uniforms[name] = value; }
  flush() {}
  createTexture() {
    const texture = {};
    this.textures.push(texture);
    return texture;
  }
  deleteTexture(texture) { this.deleted.push(texture); }
  createFramebuffer() {
    const framebuffer = {};
    this.framebuffers.push(framebuffer);
    return framebuffer;
  }
  deleteFramebuffer(framebuffer) { this.deleted.push(framebuffer); }
  bindTexture(target, texture) { this.boundTexture = texture; }
  texParameteri() {}
  texImage2D(...args) { this.textureUploads.push(args); }
  bindFramebuffer() {}
  framebufferTexture2D(...args) { this.framebufferAttachments.push(args); }
  checkFramebufferStatus() { return this.FRAMEBUFFER_COMPLETE; }
  activeTexture(unit) { this.activeTextureUnit = unit; }
  readPixels(x, y, width, height, format, type, pixels) {
    this.readPixelsArgs = [x, y, width, height, format, type];
    if (pixels && typeof pixels.fill === 'function') pixels.fill(0);
  }
  uniform3f(name, x, y, z) { this.uniforms[name] = [x, y, z]; }
  useProgram(program) { this.usedPrograms.push(program); }
  drawArrays(...args) {
    this.drawArgs = args;
    this.drawCount += 1;
  }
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
    expect(gl.shaders).toHaveLength(4);
    expect(gl.programs).toHaveLength(2);
    expect(gl.buffers).toHaveLength(1);
    expect(gl.vertexArrays).toHaveLength(1);
    expect(gl.textures).toHaveLength(2);
    expect(gl.framebuffers).toHaveLength(1);
    await engine.dispose();
    expect(gl.deleted).toHaveLength(11);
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
    expect(gl.programs).toHaveLength(4);
    expect(gl.buffers).toHaveLength(2);
    await engine.dispose();
  });

  it('fails clearly when WebGL2 is unavailable', async () => {
    const engine = new WebGL2Engine({ canvas: new FakeCanvas(null) });
    await expect(engine.initialize()).rejects.toMatchObject({ code: 'CONTEXT_UNAVAILABLE', engineId: 'webgl2' });
    expect(engine.getCapabilities().available).toBe(false);
  });

  it('renders Mandelbrot with viewport coordinates and returns a completed result', async () => {
    const gl = new FakeWebGL2();
    const canvas = new FakeCanvas(gl);
    const engine = new WebGL2Engine({ canvas });
    await engine.initialize();
    const progress = [];

    const result = await engine.render({
      renderId: 7,
      fractalId: 'mandelbrot',
      parameters: { maxIterations: 250, escapeRadius: 3 },
      viewport: { centerRe: -0.5, centerIm: 0.25, verticalSpan: 2, aspectRatio: 1.5 },
      precision: { mode: 'standard' },
      quality: { level: 'normal' },
      target: { width: 120, height: 80 },
    }, { onProgress: (value) => progress.push(value) });

    expect(canvas.width).toBe(120);
    expect(canvas.height).toBe(80);
    expect(gl.viewportArgs).toEqual([0, 0, 120, 80]);
    expect(gl.uniforms).toMatchObject({
      uCenter: [-0.5, 0.25],
      uVerticalSpan: 2,
      uAspectRatio: 1.5,
      uMaxIterations: 250,
      uEscapeRadius: 3,
    });
    expect(gl.drawArgs).toEqual([gl.TRIANGLES, 0, 3]);
    expect(gl.drawCount).toBe(2);
    expect(progress).toEqual([{ renderId: 7, completedPixels: 9600, totalPixels: 9600, progress: 1 }]);
    expect(result).toMatchObject({
      renderId: 7,
      status: 'completed',
      metadata: { engine: 'webgl2', width: 120, height: 80 },
      stats: { completedPixels: 9600 },
    });
  });

  it.each([
    ['julia', 1, { cRe: -0.8, cIm: 0.156 }, { uJulia: [-0.8, 0.156] }],
    ['burning-ship', 2, {}, {}],
    ['tricorn', 3, {}, {}],
    ['multibrot', 4, { degree: 5 }, { uMultibrotDegree: 5 }],
    ['newton', 5, { epsilon: 1e-5, singularityThreshold: 1e-18 }, {
      uNewtonEpsilon: 1e-5,
      uNewtonSingularityThreshold: 1e-18,
    }],
  ])('renders %s through the shared WebGL2 fractal pass', async (fractalId, fractalCode, parameters, expectedUniforms) => {
    const gl = new FakeWebGL2();
    const engine = new WebGL2Engine({ canvas: new FakeCanvas(gl) });
    await engine.initialize();

    const result = await engine.render({
      renderId: 9,
      fractalId,
      parameters: { maxIterations: 250, escapeRadius: 3, ...parameters },
      viewport: { centerRe: 0, centerIm: 0, verticalSpan: 2, aspectRatio: 1 },
      precision: { mode: 'standard' },
      quality: { level: 'normal' },
      target: { width: 32, height: 24 },
    });

    expect(result.status).toBe('completed');
    expect(gl.uniforms.uFractalId).toBe(fractalCode);
    expect(gl.uniforms).toMatchObject(expectedUniforms);
    await engine.dispose();
  });

  it('recolors cached field data without rerunning Mandelbrot iterations', async () => {
    const gl = new FakeWebGL2();
    const canvas = new FakeCanvas(gl);
    const engine = new WebGL2Engine({ canvas });
    await engine.initialize();
    await engine.render({
      renderId: 8,
      fractalId: 'mandelbrot',
      parameters: { maxIterations: 250, escapeRadius: 3 },
      viewport: { centerRe: -0.5, centerIm: 0.25, verticalSpan: 2, aspectRatio: 1.5 },
      precision: { mode: 'standard' },
      quality: { level: 'normal' },
      target: { width: 120, height: 80 },
    });
    const drawCount = gl.drawCount;
    const mathPasses = gl.usedPrograms.filter((program) => program === gl.programs[0]).length;

    engine.setPalette({ name: 'fire' });

    expect(gl.drawCount).toBe(drawCount + 1);
    expect(gl.usedPrograms.filter((program) => program === gl.programs[0])).toHaveLength(mathPasses);
    expect(gl.usedPrograms.filter((program) => program === gl.programs[1])).toHaveLength(2);
    expect(gl.uniforms.uPaletteOffset).toBe(0);
  });
});
