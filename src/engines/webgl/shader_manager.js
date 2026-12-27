import { EngineError } from '../engine_interface.js';

/** Compiles, links and tracks WebGL shaders and programs. */
export class WebGLShaderManager {
  #gl;
  #shaders = new Set();
  #programs = new Set();

  constructor(gl) {
    if (!gl) throw new TypeError('gl is required.');
    this.#gl = gl;
  }

  createProgram(vertexSource, fragmentSource) {
    const vertex = this.compileShader(this.#gl.VERTEX_SHADER, vertexSource);
    let fragment;
    let program;
    try {
      fragment = this.compileShader(this.#gl.FRAGMENT_SHADER, fragmentSource);
      program = this.#gl.createProgram();
      if (!program) throw new EngineError('Unable to create a WebGL program.', { code: 'PROGRAM_CREATE_FAILED', engineId: 'webgl2' });
      this.#gl.attachShader(program, vertex);
      this.#gl.attachShader(program, fragment);
      this.#gl.linkProgram(program);
      if (!this.#gl.getProgramParameter(program, this.#gl.LINK_STATUS)) {
        const log = this.#gl.getProgramInfoLog(program) || 'Unknown link error.';
        throw new EngineError(`Unable to link WebGL program: ${log}`, { code: 'PROGRAM_LINK_FAILED', engineId: 'webgl2' });
      }
      this.#programs.add(program);
      return program;
    } catch (cause) {
      if (program) this.#gl.deleteProgram(program);
      throw cause;
    } finally {
      if (fragment) this.#deleteShader(fragment);
      this.#deleteShader(vertex);
    }
  }

  compileShader(type, source) {
    if (typeof source !== 'string' || !source.trim()) throw new TypeError('Shader source must be a non-empty string.');
    const shader = this.#gl.createShader(type);
    if (!shader) throw new EngineError('Unable to create a WebGL shader.', { code: 'SHADER_CREATE_FAILED', engineId: 'webgl2' });
    this.#shaders.add(shader);
    try {
      this.#gl.shaderSource(shader, source);
      this.#gl.compileShader(shader);
      if (!this.#gl.getShaderParameter(shader, this.#gl.COMPILE_STATUS)) {
        const log = this.#gl.getShaderInfoLog(shader) || 'Unknown compile error.';
        throw new EngineError(`Unable to compile WebGL shader: ${log}`, { code: 'SHADER_COMPILE_FAILED', engineId: 'webgl2' });
      }
      return shader;
    } catch (cause) {
      this.#deleteShader(shader);
      throw cause;
    }
  }

  getUniformLocations(program, names) {
    const locations = {};
    for (const name of names) locations[name] = this.#gl.getUniformLocation(program, name);
    return locations;
  }

  clear() {
    this.#shaders.clear();
    this.#programs.clear();
  }

  dispose() {
    for (const program of this.#programs) this.#gl.deleteProgram(program);
    for (const shader of this.#shaders) this.#gl.deleteShader(shader);
    this.clear();
  }

  #deleteShader(shader) {
    this.#gl.deleteShader(shader);
    this.#shaders.delete(shader);
  }
}
