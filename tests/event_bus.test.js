import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../src/core/event_bus.js';

describe('EventBus', () => {
  it('publishes payloads to a snapshot of listeners and supports unsubscribe', () => {
    const bus = new EventBus();
    const first = vi.fn();
    const second = vi.fn();
    const unsubscribe = bus.on('render:started', first);
    bus.on('render:started', second);
    expect(bus.emit('render:started', { renderId: 8 })).toBe(2);
    expect(first).toHaveBeenCalledWith({ renderId: 8 });
    expect(second).toHaveBeenCalledWith({ renderId: 8 });
    unsubscribe();
    expect(bus.emit('render:started', {})).toBe(1);
    expect(first).toHaveBeenCalledOnce();
  });

  it('supports once, explicit removal, and clearing subscriptions', () => {
    const bus = new EventBus();
    const once = vi.fn();
    const regular = vi.fn();
    bus.once('done', once);
    bus.on('done', regular);
    bus.emit('done');
    bus.emit('done');
    expect(once).toHaveBeenCalledOnce();
    expect(regular).toHaveBeenCalledTimes(2);
    expect(bus.clear('done')).toBe(1);
    expect(bus.clear()).toBe(0);
  });

  it('validates event names and listeners', () => {
    const bus = new EventBus();
    expect(() => bus.on('', () => {})).toThrow();
    expect(() => bus.on('valid', null)).toThrow();
    expect(() => bus.emit(' ')).toThrow();
  });
});
