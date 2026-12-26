import { PaletteRegistry } from './palette_registry.js';

const DEFAULT_CONFIG = Object.freeze({
  name: 'classic',
  offset: 0,
  saturation: 1,
  brightness: 1,
  invert: false,
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function modulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

function sampleGradient(stops, phase) {
  for (let index = 1; index < stops.length; index += 1) {
    const right = stops[index];
    if (phase <= right.position) {
      const left = stops[index - 1];
      const ratio = (phase - left.position) / (right.position - left.position);
      return left.color.map((channel, channelIndex) => Math.round(channel + (right.color[channelIndex] - channel) * ratio));
    }
  }
  return stops[stops.length - 1].color;
}

function transformColor(color, config) {
  const luminance = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
  return color.map((channel) => {
    const saturated = luminance + (channel - luminance) * config.saturation;
    const brightened = saturated * config.brightness;
    return Math.round(clamp(config.invert ? 255 - brightened : brightened, 0, 255));
  });
}

/** Converts saved fractal fields into pixels without running mathematical iterations. */
export class PaletteManager {
  #registry;

  constructor({ registry = new PaletteRegistry() } = {}) {
    if (!registry || typeof registry.get !== 'function' || typeof registry.register !== 'function') {
      throw new TypeError('A compatible palette registry is required.');
    }
    this.#registry = registry;
  }

  get paletteNames() {
    return this.#registry.names;
  }

  register(name, palette) {
    this.#registry.register(name, palette);
    return this;
  }

  getPalette(name) {
    return this.#registry.get(name);
  }

  validateConfig(config = DEFAULT_CONFIG) {
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new TypeError('Palette config must be an object.');
    const name = config.name ?? DEFAULT_CONFIG.name;
    const offset = config.offset ?? DEFAULT_CONFIG.offset;
    const saturation = config.saturation ?? DEFAULT_CONFIG.saturation;
    const brightness = config.brightness ?? DEFAULT_CONFIG.brightness;
    const invert = config.invert ?? DEFAULT_CONFIG.invert;
    if (typeof name !== 'string') throw new TypeError('palette.name must be a string.');
    if (typeof offset !== 'number' || !Number.isFinite(offset)) throw new RangeError('palette.offset must be finite.');
    if (typeof saturation !== 'number' || !Number.isFinite(saturation) || saturation < 0 || saturation > 10) {
      throw new RangeError('palette.saturation must be between 0 and 10.');
    }
    if (typeof brightness !== 'number' || !Number.isFinite(brightness) || brightness < 0 || brightness > 10) {
      throw new RangeError('palette.brightness must be between 0 and 10.');
    }
    if (typeof invert !== 'boolean') throw new TypeError('palette.invert must be a boolean.');
    this.#registry.get(name);
    return Object.freeze({ name: name.trim().toLowerCase(), offset, saturation, brightness, invert });
  }

  colorize(frame, config = DEFAULT_CONFIG) {
    if (!frame || typeof frame !== 'object' || !frame.data) throw new TypeError('A render frame is required.');
    const width = frame.width;
    const height = frame.height;
    if (!Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1) {
      throw new RangeError('Frame dimensions must be positive safe integers.');
    }
    const count = width * height;
    const { iteration, smoothIteration, status, rootIndex } = frame.data;
    if (!(iteration instanceof Uint32Array) || iteration.length !== count
        || !(status instanceof Uint8Array) || status.length !== count
        || (smoothIteration !== undefined && (!(smoothIteration instanceof Float32Array) || smoothIteration.length !== count))
        || (rootIndex !== undefined && (!(rootIndex instanceof Uint8Array) || rootIndex.length !== count))) {
      throw new TypeError('Frame data does not match the render dimensions.');
    }
    const normalized = this.validateConfig(config);
    const palette = this.#registry.get(normalized.name);
    const pixels = new Uint8ClampedArray(count * 4);

    for (let index = 0; index < count; index += 1) {
      let color;
      const pixelStatus = status[index];
      if (pixelStatus === 0) {
        const value = Number.isFinite(smoothIteration?.[index]) ? smoothIteration[index] : iteration[index];
        const phase = modulo(value / 64 + normalized.offset, 1);
        color = sampleGradient(palette.stops, phase);
      } else if (pixelStatus === 1) {
        color = palette.inside;
      } else if (pixelStatus === 2) {
        color = palette.roots[rootIndex?.[index] ?? 255] ?? palette.invalid;
      } else if (pixelStatus === 3) {
        color = palette.notConverged;
      } else if (pixelStatus === 4) {
        color = palette.singular;
      } else {
        color = palette.invalid;
      }
      const transformed = transformColor(color, normalized);
      const offset = index * 4;
      pixels[offset] = transformed[0];
      pixels[offset + 1] = transformed[1];
      pixels[offset + 2] = transformed[2];
      pixels[offset + 3] = 255;
    }
    return pixels;
  }
}
