/**
 * Collects raw microphone packets of any size and hands out overlapping frames
 * of a fixed duration. Phones deliver packets irregularly; analysis needs a
 * steady window.
 */
export class PcmBuffer {
  private ring = new Float32Array(0);
  private frame = new Float32Array(0);
  private write = 0;
  private filled = 0;
  private sinceLast = 0;
  private hop = 0;
  private rate = 0;

  constructor(
    private readonly frameSeconds: number,
    private readonly hopSeconds: number,
    private readonly onFrame: (frame: Float32Array, sampleRate: number) => void,
  ) {}

  push(packet: Float32Array, sampleRate: number) {
    if (sampleRate !== this.rate) this.resize(sampleRate);
    const size = this.ring.length;
    for (let i = 0; i < packet.length; i++) {
      this.ring[this.write] = packet[i];
      this.write = this.write + 1 === size ? 0 : this.write + 1;
      if (this.filled < size) this.filled++;
      if (++this.sinceLast >= this.hop && this.filled === size) {
        this.sinceLast = 0;
        this.emit();
      }
    }
  }

  /** Forgets everything heard so far. */
  clear() {
    this.filled = 0;
    this.write = 0;
    this.sinceLast = 0;
  }

  private resize(rate: number) {
    this.rate = rate;
    this.ring = new Float32Array(Math.round(rate * this.frameSeconds));
    this.frame = new Float32Array(this.ring.length);
    this.hop = Math.max(1, Math.round(rate * this.hopSeconds));
    this.clear();
  }

  /** The frame is reused: read it before returning, do not keep it. */
  private emit() {
    const tail = this.ring.length - this.write;
    this.frame.set(this.ring.subarray(this.write), 0);
    this.frame.set(this.ring.subarray(0, this.write), tail);
    this.onFrame(this.frame, this.rate);
  }
}
