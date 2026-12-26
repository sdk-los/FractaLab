import { describe, expect, it, vi } from 'vitest';
import { RenderQueue } from '../src/core/render_queue.js';

describe('RenderQueue', () => {
  it('throttles previews and debounces the latest final task', async () => {
    vi.useFakeTimers();
    const preview = vi.fn();
    const final = vi.fn();
    const queue = new RenderQueue({ throttleMs: 80, debounceMs: 180 });

    const first = queue.scheduleViewportUpdate({ preview, final });
    expect(preview).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(20);
    const second = queue.scheduleViewportUpdate({ preview, final });
    vi.advanceTimersByTime(60);
    expect(preview).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(180);
    await Promise.all([first, second]);
    expect(final).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('coalesces pending tasks and drops stale callback checks', async () => {
    vi.useFakeTimers();
    let firstIsCurrent;
    const queue = new RenderQueue({ throttleMs: 80, debounceMs: 180 });

    const first = queue.scheduleViewportUpdate({
      preview: ({ isCurrent }) => { firstIsCurrent = isCurrent; },
      final: vi.fn(),
    });
    const second = queue.scheduleViewportUpdate({
      preview: vi.fn(),
      final: vi.fn(),
    });

    expect(firstIsCurrent()).toBe(false);
    vi.advanceTimersByTime(80);
    vi.advanceTimersByTime(180);
    await Promise.all([first, second]);
    vi.useRealTimers();
  });

  it('runs final only after the current preview completes', async () => {
    vi.useFakeTimers();
    let finishPreview;
    const final = vi.fn();
    const queue = new RenderQueue({ throttleMs: 80, debounceMs: 180 });

    const pending = queue.scheduleViewportUpdate({
      preview: () => new Promise((resolve) => { finishPreview = resolve; }),
      final,
    });
    vi.advanceTimersByTime(180);
    expect(final).not.toHaveBeenCalled();

    finishPreview();
    await Promise.resolve();
    await pending;
    expect(final).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('clears pending timers on disposal', async () => {
    vi.useFakeTimers();
    const preview = vi.fn();
    const final = vi.fn();
    const queue = new RenderQueue({ throttleMs: 80, debounceMs: 180 });

    const pending = queue.scheduleViewportUpdate({ preview, final });
    queue.dispose();
    vi.runAllTimers();
    await pending;

    expect(preview).toHaveBeenCalledOnce();
    expect(final).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
