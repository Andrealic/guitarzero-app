/** A value that changes every frame. Listeners update the page directly, without a React render. */
export class Signal {
  private listeners = new Set<(value: number) => void>();
  constructor(private value: number) {}

  get = () => this.value;

  set(value: number) {
    this.value = value;
    this.listeners.forEach((l) => l(value));
  }

  subscribe(listener: (value: number) => void): () => void {
    this.listeners.add(listener);
    listener(this.value);
    return () => this.listeners.delete(listener);
  }
}
