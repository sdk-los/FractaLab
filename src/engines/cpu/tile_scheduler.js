const DEFAULT_TILE_SIZE = 64;

/** Build a center-first queue of non-overlapping tiles covering a render target. */
export function createTileQueue(width, height, tileSize = DEFAULT_TILE_SIZE) {
  for (const [name, value] of [['width', width], ['height', height], ['tileSize', tileSize]]) {
    if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`${name} must be a positive safe integer.`);
  }

  const tiles = [];
  let tileId = 0;
  for (let y = 0; y < height; y += tileSize) {
    for (let x = 0; x < width; x += tileSize) {
      const tile = { tileId: tileId++, x, y, width: Math.min(tileSize, width - x), height: Math.min(tileSize, height - y) };
      const centerX = x + tile.width / 2 - width / 2;
      const centerY = y + tile.height / 2 - height / 2;
      tiles.push({ ...tile, priority: centerX * centerX + centerY * centerY });
    }
  }
  tiles.sort((a, b) => a.priority - b.priority || a.y - b.y || a.x - b.x);
  return tiles.map(({ priority: _priority, ...tile }) => Object.freeze(tile));
}

export class TileScheduler {
  #queue;
  #cursor = 0;
  #cancelled = false;

  constructor(width, height, tileSize = DEFAULT_TILE_SIZE) {
    this.#queue = createTileQueue(width, height, tileSize);
  }

  get totalTiles() { return this.#queue.length; }
  get completedTiles() { return this.#cursor; }
  get cancelled() { return this.#cancelled; }

  next() {
    if (this.#cancelled || this.#cursor >= this.#queue.length) return null;
    return this.#queue[this.#cursor++];
  }

  cancel() {
    this.#cancelled = true;
    this.#queue.length = this.#cursor;
  }
}
