/* Tiny Web Audio synth — no audio files, no external requests. */

class Sfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.5
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, to?: number, vibrato = 0) {
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const t0 = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    if (vibrato) {
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 18
      lfoGain.gain.value = vibrato
      lfo.connect(lfoGain).connect(osc.frequency)
      lfo.start(t0)
      lfo.stop(t0 + dur)
    }
    osc.connect(g).connect(this.master)
    osc.start(t0)
    osc.stop(t0 + dur + 0.02)
  }

  private noise(dur: number, vol: number, delay = 0, hp = 1800) {
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const t0 = ctx.currentTime + delay
    const len = Math.floor(ctx.sampleRate * dur)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = hp
    const g = ctx.createGain()
    g.gain.value = vol
    src.connect(filter).connect(g).connect(this.master)
    src.start(t0)
  }

  shutter(muted: boolean) {
    if (muted) return
    this.noise(0.06, 0.35, 0, 2400)
    this.tone(1180, 0.05, 'square', 0.12)
    this.tone(560, 0.07, 'triangle', 0.1, 0.03)
  }

  coin(muted: boolean) {
    if (muted) return
    this.tone(1046, 0.09, 'triangle', 0.2)
    this.tone(1568, 0.16, 'triangle', 0.16, 0.06)
  }

  meow(muted: boolean) {
    if (muted) return
    this.tone(520, 0.12, 'sawtooth', 0.06, 0, 760, 22)
    this.tone(760, 0.2, 'sawtooth', 0.05, 0.1, 420, 16)
  }

  levelup(muted: boolean) {
    if (muted) return
    const notes = [523, 659, 784, 1046]
    notes.forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.17, i * 0.08))
  }

  upgrade(muted: boolean) {
    if (muted) return
    this.tone(392, 0.12, 'triangle', 0.15)
    this.tone(587, 0.18, 'triangle', 0.15, 0.08)
    this.noise(0.12, 0.1, 0.02, 900)
  }

  buy(muted: boolean) {
    if (muted) return
    this.tone(880, 0.1, 'sine', 0.18)
    this.tone(1320, 0.22, 'sine', 0.14, 0.07)
    this.tone(1760, 0.2, 'sine', 0.09, 0.14)
  }

  fever(muted: boolean) {
    if (muted) return
    const notes = [523, 659, 784, 1046, 1318]
    notes.forEach((f, i) => this.tone(f, 0.2, 'square', 0.08, i * 0.06))
    this.noise(0.3, 0.12, 0, 1200)
  }

  fanfare(muted: boolean) {
    if (muted) return
    const notes = [523, 523, 659, 784, 1046, 784, 1046]
    notes.forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.14, i * 0.11))
  }

  deny(muted: boolean) {
    if (muted) return
    this.tone(180, 0.1, 'sawtooth', 0.07, 0, 120)
    this.tone(140, 0.12, 'sawtooth', 0.06, 0.08, 100)
  }
}

export const sfx = new Sfx()
