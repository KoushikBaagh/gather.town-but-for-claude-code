// Fixed circular buffer: O(1) push, bounded memory, oldest overwritten.
export class RingBuffer<T> {
  private buf: T[];
  private head = 0;
  private size = 0;

  constructor(private capacity = 256) {
    this.buf = new Array(capacity);
  }

  push(item: T) {
    this.buf[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
    if (this.size < this.capacity) this.size++;
  }

  // last n items, oldest first
  last(n: number): T[] {
    const count = Math.min(n, this.size);
    const out: T[] = [];
    for (let k = count; k >= 1; k--) {
      const i = (this.head - k + this.capacity * 2) % this.capacity;
      out.push(this.buf[i]);
    }
    return out;
  }

  get length() {
    return this.size;
  }
}
