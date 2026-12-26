const stop = (position, color) => Object.freeze({ position, color: Object.freeze(color) });

function palette(stops, { inside, roots, notConverged, singular, invalid } = {}) {
  return Object.freeze({
    stops: Object.freeze(stops),
    inside: Object.freeze(inside ?? [8, 14, 24]),
    roots: Object.freeze((roots ?? [[30, 100, 96], [74, 45, 105], [186, 92, 58]]).map(Object.freeze)),
    notConverged: Object.freeze(notConverged ?? [120, 30, 45]),
    singular: Object.freeze(singular ?? [186, 92, 58]),
    invalid: Object.freeze(invalid ?? [0, 0, 0]),
  });
}

export const BUILTIN_PALETTES = Object.freeze({
  classic: palette([
    stop(0, [8, 14, 24]),
    stop(0.25, [24, 57, 94]),
    stop(0.55, [88, 126, 199]),
    stop(0.78, [184, 212, 192]),
    stop(1, [237, 183, 99]),
  ]),
  fire: palette([
    stop(0, [18, 9, 24]),
    stop(0.24, [70, 24, 61]),
    stop(0.5, [157, 58, 80]),
    stop(0.76, [237, 140, 86]),
    stop(1, [255, 226, 149]),
  ]),
  ice: palette([
    stop(0, [8, 21, 37]),
    stop(0.28, [20, 75, 102]),
    stop(0.58, [65, 154, 166]),
    stop(0.82, [163, 222, 205]),
    stop(1, [237, 246, 216]),
  ]),
  electric: palette([
    stop(0, [12, 10, 35]),
    stop(0.22, [52, 25, 137]),
    stop(0.48, [99, 59, 231]),
    stop(0.72, [31, 202, 239]),
    stop(1, [236, 255, 160]),
  ]),
  ocean: palette([
    stop(0, [4, 16, 28]),
    stop(0.25, [8, 47, 70]),
    stop(0.52, [18, 104, 123]),
    stop(0.76, [78, 169, 165]),
    stop(1, [221, 239, 201]),
  ]),
  neon: palette([
    stop(0, [15, 10, 31]),
    stop(0.25, [67, 18, 114]),
    stop(0.5, [217, 35, 190]),
    stop(0.76, [20, 226, 215]),
    stop(1, [242, 255, 144]),
  ]),
  sunset: palette([
    stop(0, [35, 20, 50]),
    stop(0.24, [116, 43, 89]),
    stop(0.52, [230, 91, 92]),
    stop(0.76, [247, 157, 88]),
    stop(1, [255, 226, 154]),
  ]),
  monochrome: palette([
    stop(0, [12, 12, 12]),
    stop(0.25, [52, 52, 52]),
    stop(0.5, [110, 110, 110]),
    stop(0.75, [178, 178, 178]),
    stop(1, [244, 244, 244]),
  ]),
  spectrum: palette([
    stop(0, [100, 30, 180]),
    stop(0.2, [40, 96, 230]),
    stop(0.4, [30, 210, 190]),
    stop(0.6, [170, 236, 70]),
    stop(0.8, [247, 184, 60]),
    stop(1, [238, 66, 86]),
  ]),
  ember: palette([
    stop(0, [39, 19, 41]),
    stop(0.32, [157, 66, 98]),
    stop(0.66, [237, 140, 86]),
    stop(1, [242, 211, 140]),
  ]),
});
