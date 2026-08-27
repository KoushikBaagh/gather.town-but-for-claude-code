// Bounded seen-set for event dedupe. Map keeps insertion order, so
// the first key is the oldest — O(1) evict.
export class LruSet {
  private map = new Map<string, true>();

  constructor(private capacity = 50_000) {}

  has(key: string) {
    return this.map.has(key);
  }

  add(key: string) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, true);
    if (this.map.size > this.capacity) {
      this.map.delete(this.map.keys().next().value as string);
    }
  }
}
