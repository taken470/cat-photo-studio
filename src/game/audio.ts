/* Tiny Web Audio synth — no audio files, no external requests, no paid APIs.
 *
 * 2026-12 확장
 *  - 마스터 볼륨(0~100) · BGM ON/OFF · 효과음 ON/OFF 를 localStorage 에 저장·복원
 *  - 모바일 Safari/Chrome 오토플레이 정책 대응: 첫 터치/클릭에서 AudioContext.resume()
 *  - 효과음 6종 추가: 도어벨 · 인화기 · 보정 스와이프 · 골골송 · 콤보 셔터 · 셔터 예열 스윕
 *
 * 소리는 전부 오실레이터와 그 자리에서 만든 노이즈 버퍼로 합성한다. 네트워크 요청 0건.
 */

export const AUDIO_KEY = 'cat-photo-studio-audio-v1'

export interface AudioConfig {
  /** 마스터 볼륨 0~100 */
  master: number
  /** BGM 켜기/끄기 */
  bgm: boolean
  /** 효과음 켜기/끄기 */
  sfx: boolean
}

const DEFAULTS: AudioConfig = { master: 70, bgm: true, sfx: true }

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** 0~100 을 게인으로 — 귀에 자연스럽게 들리도록 살짝 커브를 준다 */
export const volumeToGain = (percent: number) => Math.pow(clamp(percent, 0, 100) / 100, 1.6)

function readConfig(): AudioConfig {
  const base: AudioConfig = { ...DEFAULTS }
  try {
    if (typeof localStorage === 'undefined') return base
    const raw = localStorage.getItem(AUDIO_KEY)
    if (!raw) return base
    const p = JSON.parse(raw) as Partial<AudioConfig>
    const master = Number(p.master ?? DEFAULTS.master)
    base.master = Number.isFinite(master) ? clamp(master, 0, 100) : DEFAULTS.master
    base.bgm = p.bgm !== false
    base.sfx = p.sfx !== false
  } catch {
    /* 저장소가 막혀 있으면 기본값으로 */
  }
  return base
}

export const audioConfig: AudioConfig = readConfig()

type ConfigListener = (config: AudioConfig) => void
const configListeners: ConfigListener[] = []

export function onAudioConfigChange(fn: ConfigListener): () => void {
  configListeners.push(fn)
  return () => {
    const i = configListeners.indexOf(fn)
    if (i >= 0) configListeners.splice(i, 1)
  }
}

export function saveAudioConfig() {
  try {
    localStorage.setItem(AUDIO_KEY, JSON.stringify(audioConfig))
  } catch {
    /* 저장소가 막혀 있으면 이번 세션만 적용 */
  }
}

/** 오디오 설정을 바꾸고, 저장한 뒤, 붙어 있는 BGM/효과음에 즉시 반영한다. */
export function setAudioConfig(patch: Partial<AudioConfig>) {
  if (typeof patch.master === 'number' && Number.isFinite(patch.master)) {
    audioConfig.master = clamp(Math.round(patch.master), 0, 100)
  }
  if (typeof patch.bgm === 'boolean') audioConfig.bgm = patch.bgm
  if (typeof patch.sfx === 'boolean') audioConfig.sfx = patch.sfx
  saveAudioConfig()
  audio.applyMaster()
  for (const fn of configListeners.slice()) fn(audioConfig)
}

class AudioCore {
  ctx: AudioContext | null = null
  /** 모든 소리가 지나는 최종 게인 — 마스터 볼륨이 여기에 붙는다 */
  out: GainNode | null = null
  private unlocked = false

  ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
      this.out = this.ctx.createGain()
      this.out.gain.value = volumeToGain(audioConfig.master)
      this.out.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    return this.ctx
  }

  /** 마스터 볼륨을 클릭 없이 부드럽게 반영 */
  applyMaster() {
    const ctx = this.ctx
    const out = this.out
    if (!ctx || !out) return
    const target = volumeToGain(audioConfig.master)
    const now = ctx.currentTime
    try {
      out.gain.cancelScheduledValues(now)
      out.gain.setTargetAtTime(target, now, 0.05)
    } catch {
      out.gain.value = target
    }
  }

  /**
   * 모바일 Safari/Chrome 은 사용자 제스처 없이는 소리를 내지 않는다.
   * 첫 터치·클릭·키 입력에서 resume() 을 걸어 두고, 잠금이 풀릴 때까지 계속 시도한다.
   */
  unlock() {
    const ctx = this.ensure()
    if (!ctx) return
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    if (this.unlocked) return
    this.unlocked = true
    if (typeof window === 'undefined') return
    const resume = () => {
      const c = this.ctx
      if (c && c.state !== 'running') void c.resume().catch(() => {})
    }
    const gestures = ['pointerdown', 'touchstart', 'touchend', 'keydown', 'click'] as const
    for (const ev of gestures) window.addEventListener(ev, resume, { passive: true })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') resume()
    })
  }
}

export const audio = new AudioCore()

/** 첫 사용자 제스처에서 부르면 오토플레이 잠금이 풀린다 (App 진입점에서 한 번) */
export const unlockAudio = () => audio.unlock()

class Sfx {
  private bus: GainNode | null = null

  private ensure(): AudioContext | null {
    const ctx = audio.ensure()
    if (!ctx) return null
    if (!this.bus && audio.out) {
      this.bus = ctx.createGain()
      this.bus.gain.value = audioConfig.sfx ? 1 : 0
      this.bus.connect(audio.out)
    }
    return ctx
  }

  /** 효과음 ON/OFF 를 클릭 없이 반영 */
  applyConfig() {
    const ctx = this.ctx()
    const bus = this.bus
    if (!ctx || !bus) return
    const target = audioConfig.sfx ? 1 : 0
    try {
      bus.gain.cancelScheduledValues(ctx.currentTime)
      bus.gain.setTargetAtTime(target, ctx.currentTime, 0.02)
    } catch {
      bus.gain.value = target
    }
  }

  private ctx(): AudioContext | null {
    return audio.ctx
  }

  private ready(muted: boolean): boolean {
    if (muted || !audioConfig.sfx) return false
    return this.ensure() !== null
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, to?: number, vibrato = 0) {
    const ctx = this.ensure()
    if (!ctx || !this.bus) return
    const t0 = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012)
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
    osc.connect(g).connect(this.bus)
    osc.start(t0)
    osc.stop(t0 + dur + 0.02)
  }

  private noise(dur: number, vol: number, delay = 0, hp = 1800) {
    const ctx = this.ensure()
    if (!ctx || !this.bus) return
    const t0 = ctx.currentTime + delay
    const len = Math.floor(ctx.sampleRate * Math.max(0.02, dur))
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
    src.connect(filter).connect(g).connect(this.bus)
    src.start(t0)
  }

  /** 종소리 — 사인 배음을 겹쳐 맑게 울린다 (도어벨·인화 완료음) */
  private bell(freq: number, dur: number, vol: number, delay = 0) {
    const ctx = this.ensure()
    if (!ctx || !this.bus) return
    const t0 = ctx.currentTime + delay
    const partials: [number, number][] = [[1, 1], [2.01, 0.3], [3.03, 0.11]]
    for (const [mul, amp] of partials) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      const f = freq * mul
      const d = dur * (1 - (mul - 1) * 0.24)
      osc.type = 'sine'
      osc.frequency.setValueAtTime(f, t0)
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * amp), t0 + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d)
      osc.connect(g).connect(this.bus)
      osc.start(t0)
      osc.stop(t0 + d + 0.05)
    }
  }

  /** 바람 소리 — 밴드패스 노이즈가 위로(또는 아래로) 쓸고 지나간다 (보정 스와이프) */
  private swish(dur: number, vol: number, delay = 0, from = 500, to = 4200) {
    const ctx = this.ensure()
    if (!ctx || !this.bus) return
    const t0 = ctx.currentTime + delay
    const len = Math.max(2, Math.floor(ctx.sampleRate * Math.max(0.05, dur)))
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      const p = i / len
      data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * p)
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.1
    bp.frequency.setValueAtTime(Math.max(60, from), t0)
    bp.frequency.exponentialRampToValueAtTime(Math.max(80, to), t0 + dur)
    const g = ctx.createGain()
    g.gain.value = vol
    src.connect(bp).connect(g).connect(this.bus)
    src.start(t0)
  }

  // ---- 기존 효과음 9종 ----------------------------------------------------

  shutter(muted: boolean) {
    if (!this.ready(muted)) return
    this.noise(0.06, 0.35, 0, 2400)
    this.tone(1180, 0.05, 'square', 0.12)
    this.tone(560, 0.07, 'triangle', 0.1, 0.03)
  }

  coin(muted: boolean) {
    if (!this.ready(muted)) return
    this.tone(1046, 0.09, 'triangle', 0.2)
    this.tone(1568, 0.16, 'triangle', 0.16, 0.06)
  }

  meow(muted: boolean) {
    if (!this.ready(muted)) return
    this.tone(520, 0.12, 'sawtooth', 0.06, 0, 760, 22)
    this.tone(760, 0.2, 'sawtooth', 0.05, 0.1, 420, 16)
  }

  levelup(muted: boolean) {
    if (!this.ready(muted)) return
    const notes = [523, 659, 784, 1046]
    notes.forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.17, i * 0.08))
  }

  upgrade(muted: boolean) {
    if (!this.ready(muted)) return
    this.tone(392, 0.12, 'triangle', 0.15)
    this.tone(587, 0.18, 'triangle', 0.15, 0.08)
    this.noise(0.12, 0.1, 0.02, 900)
  }

  buy(muted: boolean) {
    if (!this.ready(muted)) return
    this.tone(880, 0.1, 'sine', 0.18)
    this.tone(1320, 0.22, 'sine', 0.14, 0.07)
    this.tone(1760, 0.2, 'sine', 0.09, 0.14)
  }

  fever(muted: boolean) {
    if (!this.ready(muted)) return
    const notes = [523, 659, 784, 1046, 1318]
    notes.forEach((f, i) => this.tone(f, 0.2, 'square', 0.08, i * 0.06))
    this.noise(0.3, 0.12, 0, 1200)
  }

  fanfare(muted: boolean) {
    if (!this.ready(muted)) return
    const notes = [523, 523, 659, 784, 1046, 784, 1046]
    notes.forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.14, i * 0.11))
  }

  deny(muted: boolean) {
    if (!this.ready(muted)) return
    this.tone(180, 0.1, 'sawtooth', 0.07, 0, 120)
    this.tone(140, 0.12, 'sawtooth', 0.06, 0.08, 100)
  }

  // ---- 추가 효과음 6종 ----------------------------------------------------

  /** 손님 입장 도어벨 — 문이 열리며 딩동 */
  playDoorbell(muted = false) {
    if (!this.ready(muted)) return
    this.bell(659.25, 0.85, 0.14, 0) // E5
    this.bell(523.25, 1.05, 0.13, 0.26) // C5
    this.tone(2637, 0.3, 'sine', 0.02, 0.02)
  }

  /** 인화기 출력 — 모터 소리와 종이 이송, 마지막에 완료 종소리 */
  playPrint(muted = false) {
    if (!this.ready(muted)) return
    this.tone(96, 0.58, 'sawtooth', 0.045, 0, 136)
    this.tone(192, 0.58, 'triangle', 0.02, 0, 250)
    this.swish(0.5, 0.045, 0.02, 900, 1800)
    for (let i = 0; i < 7; i++) this.noise(0.028, 0.075, 0.05 + i * 0.072, 3400)
    this.bell(1046.5, 0.45, 0.07, 0.64)
  }

  /** 보정 스와이프 — 사진 위를 손끝으로 쓸어 넘기는 소리 */
  playRetouch(muted = false) {
    if (!this.ready(muted)) return
    this.swish(0.34, 0.11, 0, 420, 3800)
    this.tone(880, 0.28, 'sine', 0.045, 0.04, 1320)
  }

  /** 고양이 골골송 — 낮게 울리는 노이즈를 24Hz 로 진동시켜 만든다 */
  playPurr(muted = false) {
    const ctx = this.ensure()
    if (!ctx || !this.bus || muted || !audioConfig.sfx) return
    const t0 = ctx.currentTime
    const dur = 1.15
    const len = Math.floor(ctx.sampleRate * dur)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buf
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 460
    lp.Q.value = 5
    const am = ctx.createGain()
    am.gain.value = 0.06
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 24
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 0.055
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.exponentialRampToValueAtTime(1, t0 + 0.16)
    env.gain.setValueAtTime(1, t0 + dur - 0.4)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    lfo.connect(lfoGain).connect(am.gain)
    src.connect(lp).connect(am).connect(env).connect(this.bus)
    src.start(t0)
    lfo.start(t0)
    lfo.stop(t0 + dur + 0.05)
    src.stop(t0 + dur + 0.05)
    // 몸통을 받쳐 주는 낮은 진동
    this.tone(132, 1.0, 'sine', 0.05, 0.02, 118, 3)
  }

  /** 연속 촬영 콤보 — 찰칵 소리가 반음씩 올라간다 (combo 1 = 기본 음) */
  playComboShutter(combo: number, muted = false) {
    if (!this.ready(muted)) return
    const step = clamp(Math.round(combo) - 1, 0, 8)
    const k = Math.pow(2, step / 12)
    const bright = Math.min(2.2, 1 + step * 0.12)
    this.noise(0.055, 0.32, 0, 2400 * bright)
    this.tone(1180 * k, 0.05, 'square', 0.12)
    this.tone(560 * k, 0.07, 'triangle', 0.1, 0.03)
    if (step >= 3) this.bell(1568 * k, 0.18, 0.035, 0.05)
  }

  /** 셔터 예열 — 게이지가 찰수록 더 높고 밝게 차오르는 스윕 */
  playWarmup(progress: number, muted = false) {
    if (!this.ready(muted)) return
    const p = clamp(progress, 0, 1)
    const from = 280 + p * 260
    const to = 620 + p * 900
    this.tone(from, 0.16, 'sine', 0.06 + p * 0.03, 0, to)
    this.noise(0.1, 0.03 + p * 0.03, 0, 2200 + p * 2400)
    if (p >= 0.99) {
      this.bell(1046.5, 0.5, 0.09, 0.04)
      this.bell(1568, 0.4, 0.05, 0.12)
    }
  }
}

export const sfx = new Sfx()

// 설정이 바뀌면 효과음 버스 게인도 따라간다
onAudioConfigChange(() => sfx.applyConfig())
