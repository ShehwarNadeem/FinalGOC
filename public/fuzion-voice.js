// Resample microphone audio to 16 kHz mono, 40 ms packets. Nothing from
// the microphone is routed back to the local speakers.
class VoiceCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Uint8Array(640)
    this.used = this.phase = this.sum = this.samples = 0
  }
  process(inputs) {
    const samples = inputs[0]?.[0]
    if (!samples) return true
    for (const sample of samples) {
      this.sum += sample
      this.samples++
      this.phase += 16000
      if (this.phase < sampleRate) continue
      this.phase -= sampleRate
      const level = Math.max(-1, Math.min(1, this.sum / this.samples))
      this.samples = this.sum = 0
      const magnitude = Math.round(
        (127 * Math.log1p(255 * Math.abs(level))) / Math.log(256),
      )
      this.frame[this.used++] = level < 0 ? 128 + magnitude : magnitude
      if (this.used === 640) {
        this.port.postMessage(this.frame)
        this.used = 0
      }
    }
    return true
  }
}
registerProcessor('fuzion-voice', VoiceCapture)
