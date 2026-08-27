// Exponentially weighted moving average — smooths event rate into a
// stable "intensity" that drives avatar animation speed.
export class Ewma {
  private v = 0;

  constructor(private alpha = 0.3) {}

  update(x: number) {
    this.v = this.alpha * x + (1 - this.alpha) * this.v;
    return this.v;
  }

  value() {
    return this.v;
  }
}
