import { describe, expect, it } from 'vitest';
import { Welford } from './welford';

describe('Welford', () => {
  it('matches the naive two-pass mean and variance', () => {
    const xs = [4, 8, 15, 16, 23, 42, 7, 11];
    const w = new Welford();
    xs.forEach((x) => w.add(x));

    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const variance =
      xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1);

    expect(w.mean()).toBeCloseTo(mean, 10);
    expect(w.variance()).toBeCloseTo(variance, 10);
  });

  it('z-score is 0 with no spread', () => {
    const w = new Welford();
    w.add(5);
    w.add(5);
    expect(w.z(5)).toBe(0);
  });
});
