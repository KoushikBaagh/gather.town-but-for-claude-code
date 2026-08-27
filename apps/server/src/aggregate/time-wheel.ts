// Ring of time buckets for sliding-window sums ("tokens last hour").
// Add and read touch at most bucketCount slots — constant cost, no
// per-event allocations, memory bounded regardless of event rate.
export class TimeWheel {
  private buckets: number[];
  private stamps: number[];

  constructor(private bucketCount = 60, private bucketMs = 60_000) {
    this.buckets = new Array(bucketCount).fill(0);
    this.stamps = new Array(bucketCount).fill(-1);
  }

  add(amount: number, now: number) {
    const stamp = Math.floor(now / this.bucketMs);
    const i = stamp % this.bucketCount;
    if (this.stamps[i] !== stamp) {
      // slot belongs to an older window — recycle it
      this.buckets[i] = 0;
      this.stamps[i] = stamp;
    }
    this.buckets[i] += amount;
  }

  total(now: number): number {
    const newest = Math.floor(now / this.bucketMs);
    let sum = 0;
    for (let i = 0; i < this.bucketCount; i++) {
      if (this.stamps[i] >= 0 && newest - this.stamps[i] < this.bucketCount) {
        sum += this.buckets[i];
      }
    }
    return sum;
  }

  // oldest→newest per-bucket values, for sparklines
  series(now: number): number[] {
    const newest = Math.floor(now / this.bucketMs);
    const out: number[] = [];
    for (let k = this.bucketCount - 1; k >= 0; k--) {
      const stamp = newest - k;
      const i = ((stamp % this.bucketCount) + this.bucketCount) % this.bucketCount;
      out.push(this.stamps[i] === stamp ? this.buckets[i] : 0);
    }
    return out;
  }
}
