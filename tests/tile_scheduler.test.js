import { describe, expect, it } from 'vitest';
import { createTileQueue, TileScheduler } from '../src/engines/cpu/tile_scheduler.js';

describe('CPU tile scheduler', () => {
  it('covers an image with bounded edge tiles and prioritizes the center', () => {
    const tiles = createTileQueue(130, 70, 64);
    expect(tiles).toHaveLength(6);
    expect(tiles.reduce((area, tile) => area + tile.width * tile.height, 0)).toBe(130 * 70);
    expect(tiles.every((tile) => tile.width <= 64 && tile.height <= 64)).toBe(true);
    expect(tiles[0]).toMatchObject({ x: 64, y: 0, width: 64, height: 64 });
    expect(tiles.at(-1)).toMatchObject({ x: 128, y: 64, width: 2, height: 6 });
  });

  it('stops handing out work after cancellation', () => {
    const scheduler = new TileScheduler(128, 128, 64);
    expect(scheduler.next()).not.toBeNull();
    scheduler.cancel();
    expect(scheduler.next()).toBeNull();
    expect(scheduler.cancelled).toBe(true);
  });

  it('rejects invalid dimensions', () => {
    expect(() => createTileQueue(10, 10, 0)).toThrow(RangeError);
  });
});
