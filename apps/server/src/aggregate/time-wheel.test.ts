import { describe, expect, it } from 'vitest';
import { TimeWheel } from './time-wheel';

const MIN = 60_000;

describe('TimeWheel', () => {
  it('sums within the window', () => {
    const w = new TimeWheel(60, MIN);
    w.add(100, 0);
    w.add(50, 30 * MIN);
    expect(w.total(30 * MIN)).toBe(150);
  });

  it('evicts buckets older than the window', () => {
    const w = new TimeWheel(60, MIN);
    w.add(100, 0);
    w.add(50, 61 * MIN);
    expect(w.total(61 * MIN)).toBe(50);
  });

  it('recycles a slot reused after a full rotation', () => {
    const w = new TimeWheel(60, MIN);
    w.add(100, 0);
    // exactly one rotation later: same slot index, new stamp
    w.add(7, 60 * MIN);
    expect(w.total(60 * MIN)).toBe(7);
  });

  it('series is oldest-first and window-aligned', () => {
    const w = new TimeWheel(3, MIN);
    w.add(1, 0);
    w.add(2, MIN);
    w.add(3, 2 * MIN);
    expect(w.series(2 * MIN)).toEqual([1, 2, 3]);
    expect(w.series(3 * MIN)).toEqual([2, 3, 0]);
  });

  it('handles long gaps with stale slots', () => {
    const w = new TimeWheel(3, MIN);
    w.add(5, 0);
    expect(w.total(100 * MIN)).toBe(0);
    expect(w.series(100 * MIN)).toEqual([0, 0, 0]);
  });
});
