'use strict';

// Deze stille zijtak kopieert de master. De luidsprekers gebruiken het directe pad.
class PatrickRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(2048);
    this.used = 0;
    this.left = Math.round(180 * sampleRate);
    this.port.onmessage = () => this.end();
  }
  flush() {
    if (!this.used) return;
    this.port.postMessage(this.block.subarray(0, this.used), [this.block.buffer]);
    this.block = new Float32Array(2048);
    this.used = 0;
  }
  end() {
    this.left = 0;
    this.flush();
    this.port.postMessage(null);
  }
  process(inputs, outputs) {
    if (!this.left) return false;
    const mono = inputs[0][0];
    const size = Math.min(this.left, outputs[0][0].length);
    for (let i = 0; i < size; i++) {
      this.block[this.used++] = mono ? mono[i] : 0;
      if (this.used === this.block.length) this.flush();
    }
    this.left -= size;
    if (!this.left) this.end();
    return this.left > 0;
  }
}
registerProcessor('patrick-recorder', PatrickRecorder);
