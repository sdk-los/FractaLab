import { BUILTIN_PALETTES } from './palettes.js';

function validateName(name) {
  if (typeof name !== 'string' || !name.trim()) throw new TypeError('Palette name must be a non-empty string.');
  return name.trim().toLowerCase();
}

function validateColor(color, name) {
  if (!Array.isArray(color) || color.length !== 3) throw new TypeError(`${name} must contain three RGB channels.`);
  for (const channel of color) {
    if (!Number.isInteger(channel) || channel < 0 || channel > 255) {
      throw new RangeError(`${name} channels must be integers between 0 and 255.`);
    }
  }
  return Object.freeze([...color]);
}

function validatePalette(name, value) {
  if (!value || typeof value !== 'object') throw new TypeError(`Palette "${name}" must be an object.`);
  if (!Array.isArray(value.stops) || value.stops.length < 2) {
    throw new RangeError(`Palette "${name}" needs at least two gradient stops.`);
  }
  let previous = -1;
  const stops = value.stops.map((item, index) => {
    if (!item || typeof item !== 'object' || typeof item.position !== 'number'
        || !Number.isFinite(item.position) || item.position < 0 || item.position > 1
        || item.position <= previous) {
      throw new RangeError(`Palette "${name}" stop ${index} has an invalid position.`);
    }
    previous = item.position;
    return Object.freeze({ position: item.position, color: validateColor(item.color, `Palette "${name}" stop ${index}`) });
  });
  if (stops[0].position !== 0 || stops[stops.length - 1].position !== 1) {
    throw new RangeError(`Palette "${name}" gradient must span positions 0 and 1.`);
  }
  return Object.freeze({
    stops: Object.freeze(stops),
    inside: validateColor(value.inside ?? [8, 14, 24], `Palette "${name}" inside color`),
    roots: Object.freeze((value.roots ?? [[30, 100, 96], [74, 45, 105], [186, 92, 58]])
      .map((color, index) => validateColor(color, `Palette "${name}" root ${index}`))),
    notConverged: validateColor(value.notConverged ?? [120, 30, 45], `Palette "${name}" not-converged color`),
    singular: validateColor(value.singular ?? [186, 92, 58], `Palette "${name}" singular color`),
    invalid: validateColor(value.invalid ?? [0, 0, 0], `Palette "${name}" invalid color`),
  });
}

/** Stores immutable named palettes and supports registering custom palettes. */
export class PaletteRegistry {
  #palettes = new Map();

  constructor(palettes = BUILTIN_PALETTES) {
    if (!palettes || typeof palettes !== 'object') throw new TypeError('Palettes must be an object.');
    for (const [name, value] of Object.entries(palettes)) this.register(name, value);
  }

  register(name, value) {
    const normalizedName = validateName(name);
    const palette = validatePalette(normalizedName, value);
    this.#palettes.set(normalizedName, palette);
    return this;
  }

  get(name) {
    const normalizedName = validateName(name);
    const palette = this.#palettes.get(normalizedName);
    if (!palette) throw new RangeError(`Unknown palette: ${normalizedName}.`);
    return palette;
  }

  has(name) {
    try {
      this.get(name);
      return true;
    } catch (error) {
      if (error instanceof RangeError) return false;
      throw error;
    }
  }

  get names() {
    return Object.freeze([...this.#palettes.keys()]);
  }
}
