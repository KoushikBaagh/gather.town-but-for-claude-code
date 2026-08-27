import { describe, expect, it } from 'vitest';
import { RingBuffer } from './ring-buffer';

describe('RingBuffer', () => {
  it('keeps the newest items when full', () => {
    const r = new RingBuffer<number>(3);
    [1, 2, 3, 4, 5].forEach((x) => r.push(x));
    expect(r.last(3)).toEqual([3, 4, 5]);
    expect(r.length).toBe(3);
  });

  it('returns fewer items than asked when not full', () => {
    const r = new RingBuffer<number>(5);
    r.push(1);
    r.push(2);
    expect(r.last(5)).toEqual([1, 2]);
  });
});
