// Runs on the audio thread. Groups the tiny 128-sample blocks into packets and
// sends the raw samples to the app.
const PACKET = 1024;

class Capture extends AudioWorkletProcessor {
  packet = new Float32Array(PACKET);
  filled = 0;

  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      this.packet[this.filled++] = input[i];
      if (this.filled === PACKET) {
        this.port.postMessage(this.packet, [this.packet.buffer]);
        this.packet = new Float32Array(PACKET);
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor('capture', Capture);
