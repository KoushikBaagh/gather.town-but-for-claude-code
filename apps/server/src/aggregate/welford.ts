// Welford's online mean/variance: single pass, O(1) memory, stable.
// Powers "this session used 2.1σ more tokens than your usual".
export class Welford {
  count = 0;
  private mean_ = 0;
  private m2 = 0;

  add(x: number) {
    this.count++;
    const d = x - this.mean_;
    this.mean_ += d / this.count;
    this.m2 += d * (x - this.mean_);
  }

  mean() {
    return this.mean_;
  }

  variance() {
    return this.count > 1 ? this.m2 / (this.count - 1) : 0;
  }

  stddev() {
    return Math.sqrt(this.variance());
  }

  z(x: number) {
    const s = this.stddev();
    return s > 0 ? (x - this.mean_) / s : 0;
  }
}
