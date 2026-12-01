/* 고양이 사진관 타이쿤 BGM — 100% Web Audio API 로 그 자리에서 합성한다.
 *
 *  · 오디오 파일 0개 · 네트워크 요청 0건 · 유료 API 0개
 *  · 82BPM, Fmaj7–Dm7–B♭maj7–C6 네 코드가 4마디(약 11.7초)로 도는 힐링 루프
 *  · 지점 단계(branchIndex)에 따라 패드·베이스·아르페지오·글로켄·셰이커 편성이 바뀐다
 *  · 피버 타임에는 96BPM 으로 올라가고 멜로디가 16분음표로 달린다
 *  · 20초 동안 입력이 없으면 볼륨을 34% 까지 서서히 낮추고, 손이 닿으면 부드럽게 되돌린다
 *  · lookahead 스케줄러(40ms 간격 · 180ms 선예약)로 setInterval 지터에도 박자가 흔들리지 않는다
 *  · 모바일 Safari/Chrome: 첫 터치에서 AudioContext.resume() (audio.ts 의 unlockAudio)
 */

import { audio, audioConfig, onAudioConfigChange, unlockAudio } from './audio'

export const BGM_BPM = 82
export const BGM_FEVER_BPM = 96

/** 몇 초 앞까지 미리 예약할지 — 브라우저 타이머가 늦어도 소리가 끊기지 않는다 */
const LOOKAHEAD = 0.18
/** 스케줄러가 깨어나는 간격(ms) */
const TICK_MS = 40
/** 이만큼 입력이 없으면 볼륨을 낮춘다 */
const IDLE_MS = 20000
/** 소프트 슬립 때 남기는 볼륨 비율 */
const SLEEP_LEVEL = 0.34

const STEPS_PER_BAR = 16 // 16분음표
const BARS = 4

const mtof = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

interface Chord {
  /** 코드 근음 (MIDI) */
  root: number
  /** 근음에서의 반음 간격 */
  tones: number[]
}

/** Fmaj7 · Dm7 · B♭maj7 · C6 — 따뜻하고 쓸쓸하지 않은 4코드 */
const PROGRESSION: Chord[] = [
  { root: 53, tones: [0, 4, 7, 11] },
  { root: 50, tones: [0, 3, 7, 10] },
  { root: 46, tones: [0, 4, 7, 11] },
  { root: 48, tones: [0, 4, 7, 9] },
]

/** 마디별 멜로디 — 16분음표 칸에 음을 놓는다. null 은 쉼 */
const MELODY: (number | null)[][] = [
  [81, null, null, null, null, null, 84, null, null, null, null, null, 81, null, 79, null],
  [77, null, null, null, 81, null, null, null, 84, null, null, null, 81, null, null, 79],
  [86, null, null, null, null, null, 84, null, null, null, 82, null, 81, null, 79, null],
  [79, null, null, null, 81, null, null, null, 84, null, null, null, 86, null, null, 84],
]

/** 피버 타임 4마디 — 펜타토닉 16분음표 질주 */
const FEVER_RUN: number[] = [72, 74, 77, 79, 81, 84, 86, 89, 86, 84, 81, 79, 77, 74, 72, 74]

interface Arrangement {
  padGain: number
  padCut: number
  bassGain: number
  arpGain: number
  /** 아르페지오 간격(16분음표 칸) — 8 이면 마디에 두 번, 2 면 8분음표마다 */
  arpEvery: number
  bellGain: number
  shakerGain: number
  woodGain: number
  shimmer: boolean
}

/** 지점 단계 0 → 3 으로 갈수록 악기가 하나씩 얹힌다 */
const ARRANGEMENTS: Arrangement[] = [
  { padGain: 0.55, padCut: 760, bassGain: 0.30, arpGain: 0.14, arpEvery: 8, bellGain: 0.10, shakerGain: 0.018, woodGain: 0, shimmer: false },
  { padGain: 0.62, padCut: 1000, bassGain: 0.34, arpGain: 0.18, arpEvery: 4, bellGain: 0.16, shakerGain: 0.028, woodGain: 0, shimmer: false },
  { padGain: 0.68, padCut: 1320, bassGain: 0.37, arpGain: 0.21, arpEvery: 2, bellGain: 0.19, shakerGain: 0.038, woodGain: 0.05, shimmer: true },
  { padGain: 0.74, padCut: 1700, bassGain: 0.40, arpGain: 0.23, arpEvery: 2, bellGain: 0.22, shakerGain: 0.05, woodGain: 0.075, shimmer: true },
]

class Bgm {
  private bus: GainNode | null = null
  private timer: number | null = null
  private listenersAttached = false

  private nextTime = 0
  private step = 0
  private arpIdx = 0

  private branch = 0
  private fever = false
  private muted = false
  private hidden = false

  private wantPlaying = false
  private sleepTarget = 1
  private appliedGain = -1
  private lastInput = 0

  get isPlaying(): boolean {
    return this.timer !== null
  }

  get isSleeping(): boolean {
    return this.sleepTarget < 1
  }

  /** 현재 BGM 출력 게인 (0~1) — 검증 스크립트·디버그용 */
  get level(): number {
    return this.bus ? this.bus.gain.value : 0
  }

  /** 지점 단계에 맞춰 편성을 바꾼다 (0~3) */
  setBranch(index: number) {
    const next = clamp(Math.round(index) || 0, 0, ARRANGEMENTS.length - 1)
    if (next !== this.branch) this.branch = next
  }

  /** 피버 타임이면 템포를 올리고 멜로디를 달리게 한다 */
  setFever(on: boolean) {
    if (on !== this.fever) this.fever = on
  }

  /** 게임의 전체 음소거(state.muted)와 연동 */
  setMuted(on: boolean) {
    if (on === this.muted) return
    this.muted = on
    this.applyGain(0.35)
  }

  /** 첫 사용자 제스처 뒤에 호출 — 이후로는 알아서 돌아간다 */
  start() {
    if (typeof window === 'undefined') return
    this.wantPlaying = true
    unlockAudio()
    const ctx = audio.ensure()
    if (!ctx) return
    this.ensureBus(ctx)
    this.attachListeners()
    this.lastInput = Date.now()
    this.sleepTarget = 1
    this.applyGain(0.6)
    this.maybeStartTimer()
  }

  /** 명시적으로 멈춘다 (설정에서 BGM 을 끄는 경우 등) */
  stop() {
    this.wantPlaying = false
    this.stopTimer()
    this.appliedGain = -1
    this.applyGain(0.5)
  }

  /** 설정(BGM ON/OFF)이 바뀌었을 때 — 재생 의도는 유지한 채 타이머만 맞춘다 */
  syncConfig() {
    if (!audioConfig.bgm) {
      this.stopTimer()
      this.appliedGain = -1
      this.applyGain(0.4)
      return
    }
    if (this.wantPlaying) {
      this.appliedGain = -1
      this.applyGain(0.5)
      this.maybeStartTimer()
    }
  }

  dispose() {
    this.stop()
  }

  // ---- 스케줄러 -----------------------------------------------------------

  private ensureBus(ctx: AudioContext) {
    if (this.bus) return
    const out = audio.out
    if (!out) return
    const bus = ctx.createGain()
    bus.gain.value = 0
    bus.connect(out)
    this.bus = bus
  }

  private maybeStartTimer() {
    if (!this.wantPlaying || !audioConfig.bgm || this.hidden) {
      this.stopTimer()
      return
    }
    const ctx = audio.ensure()
    if (!ctx) return
    this.ensureBus(ctx)
    if (this.timer !== null) return
    this.nextTime = ctx.currentTime + 0.08
    this.step = 0
    this.arpIdx = 0
    this.appliedGain = -1
    this.timer = window.setInterval(() => this.schedule(), TICK_MS)
    this.schedule()
  }

  private stopTimer() {
    if (this.timer === null) return
    window.clearInterval(this.timer)
    this.timer = null
  }

  private schedule() {
    const ctx = audio.ctx
    if (!ctx || !this.bus) return
    this.updateSleep()

    // iOS 는 잠금이 풀리기 전까지 시계가 0에 멈춰 있다. 깨어나면 그때부터 다시 센다.
    if (ctx.state !== 'running') {
      this.nextTime = ctx.currentTime + 0.1
      return
    }

    const now = ctx.currentTime
    if (this.nextTime < now - 0.4) this.nextTime = now + 0.05 // 오래 잠겨 있었으면 몰아서 재생하지 않는다

    let guard = 0
    while (this.nextTime < now + LOOKAHEAD && guard++ < 64) {
      const beat = 60 / (this.fever ? BGM_FEVER_BPM : BGM_BPM)
      const stepDur = beat / 4
      this.scheduleStep(this.step, this.nextTime, stepDur)
      this.nextTime += stepDur
      this.step = (this.step + 1) % (STEPS_PER_BAR * BARS)
    }
  }

  private scheduleStep(step: number, t: number, stepDur: number) {
    const ctx = audio.ctx
    if (!ctx) return
    const s = step % STEPS_PER_BAR
    const bar = Math.floor(step / STEPS_PER_BAR) % BARS
    const chord = PROGRESSION[bar]
    const arr = ARRANGEMENTS[clamp(this.branch, 0, ARRANGEMENTS.length - 1)]

    // 패드 — 마디마다 코드를 길게 깐다
    if (s === 0) this.pad(ctx, t, stepDur * STEPS_PER_BAR, chord, arr)

    // 베이스 — 1·3박, 2마디마다 4박에 5도
    if (s === 0 || s === 8) this.bass(ctx, t, chord, arr)
    if (s === 12 && bar % 2 === 1) this.bass(ctx, t, chord, arr, 7)

    // 아르페지오 — 지점이 오를수록 촘촘해진다
    const arpEvery = this.fever ? 2 : arr.arpEvery
    if (s % arpEvery === 0) {
      const idx = this.arpIdx++ % 4
      const tone = chord.tones[idx % chord.tones.length]
      const octave = idx % 2 === 0 ? 12 : 24
      this.pluck(ctx, t, chord.root + tone + octave, arr.arpGain * (idx % 2 === 0 ? 1 : 0.8))
    }

    // 멜로디 — 피버에는 16분음표 질주, 평소에는 마디마다 네 음
    if (this.fever) {
      if (bar === 3) this.bell(ctx, t, FEVER_RUN[s], arr.bellGain * 0.55, 0.35)
      else if (s % 4 === 0) this.bell(ctx, t, MELODY[bar][s] ?? (chord.root + 24), arr.bellGain * 0.7, 0.5)
    } else {
      const note = MELODY[bar][s]
      if (note !== null && note !== undefined) this.bell(ctx, t, note, arr.bellGain, 1.15)
    }

    // 쉬는 칸의 옥타브 울림 — 지점 2 이상
    if (arr.shimmer && s === 8 && bar % 2 === 0) {
      const note = MELODY[bar][s]
      if (note === null || note === undefined) this.bell(ctx, t, chord.root + 24, arr.bellGain * 0.35, 1.4)
    }

    // 셰이커 · 우드블록
    if (s % 4 === 2) this.noiseHit(ctx, t, arr.shakerGain, 6800, 0.045)
    if (this.fever && s % 2 === 1) this.noiseHit(ctx, t, arr.shakerGain * 0.6, 8200, 0.03)
    if (arr.woodGain > 0 && (s === 4 || s === 12)) this.wood(ctx, t, arr.woodGain)
  }

  // ---- 악기 ---------------------------------------------------------------

  private pad(ctx: AudioContext, t: number, dur: number, chord: Chord, arr: Arrangement) {
    const bus = this.bus
    if (!bus) return
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(arr.padCut * 0.7, t)
    filter.frequency.linearRampToValueAtTime(arr.padCut, t + dur * 0.45)
    filter.Q.value = 0.6
    const g = ctx.createGain()
    const peak = arr.padGain * 0.05
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.55)
    g.gain.setValueAtTime(peak, t + dur * 0.72)
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.3)
    filter.connect(g).connect(bus)
    // 세 성부 + 살짝 어긋난 두 겹으로 두께를 준다
    for (const tone of chord.tones.slice(0, 3)) {
      const midi = chord.root + tone + 12
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.value = mtof(midi)
        osc.detune.value = detune
        osc.connect(filter)
        osc.start(t)
        osc.stop(t + dur + 0.35)
      }
    }
    const warm = ctx.createOscillator()
    const warmGain = ctx.createGain()
    warm.type = 'triangle'
    warm.frequency.value = mtof(chord.root + 12)
    warmGain.gain.value = 0.35
    warm.connect(warmGain).connect(filter)
    warm.start(t)
    warm.stop(t + dur + 0.35)
  }

  private bass(ctx: AudioContext, t: number, chord: Chord, arr: Arrangement, interval = 0) {
    const bus = this.bus
    if (!bus) return
    const midi = chord.root + interval - 12
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(mtof(midi), t)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, arr.bassGain * 0.5), t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62)
    osc.connect(g).connect(bus)
    osc.start(t)
    osc.stop(t + 0.7)
    // 휴대폰 스피커에서도 들리도록 한 옥타브 위를 살짝 겹친다
    const top = ctx.createOscillator()
    const topGain = ctx.createGain()
    top.type = 'sine'
    top.frequency.value = mtof(midi + 24)
    topGain.gain.setValueAtTime(0.0001, t)
    topGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, arr.bassGain * 0.16), t + 0.02)
    topGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
    top.connect(topGain).connect(bus)
    top.start(t)
    top.stop(t + 0.4)
  }

  private pluck(ctx: AudioContext, t: number, midi: number, gain: number) {
    const bus = this.bus
    if (!bus || gain <= 0) return
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(mtof(midi), t)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.45), t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38)
    osc.connect(g).connect(bus)
    osc.start(t)
    osc.stop(t + 0.42)
  }

  private bell(ctx: AudioContext, t: number, midi: number, gain: number, dur: number) {
    const bus = this.bus
    if (!bus || gain <= 0) return
    const partials: [number, number][] = [[1, 1], [2.01, 0.22], [3.01, 0.07]]
    for (const [mul, amp] of partials) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(mtof(midi) * mul, t)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * amp * 0.5), t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (1 - (mul - 1) * 0.3))
      osc.connect(g).connect(bus)
      osc.start(t)
      osc.stop(t + dur + 0.05)
    }
  }

  private noiseHit(ctx: AudioContext, t: number, gain: number, freq: number, dur: number) {
    const bus = this.bus
    if (!bus || gain <= 0) return
    const len = Math.max(2, Math.floor(ctx.sampleRate * dur))
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = freq
    const g = ctx.createGain()
    g.gain.value = gain
    src.connect(hp).connect(g).connect(bus)
    src.start(t)
  }

  private wood(ctx: AudioContext, t: number, gain: number) {
    const bus = this.bus
    if (!bus) return
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(1180, t)
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.06)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11)
    osc.connect(g).connect(bus)
    osc.start(t)
    osc.stop(t + 0.14)
  }

  // ---- 볼륨 · 슬립 --------------------------------------------------------

  private updateSleep() {
    const idle = Date.now() - this.lastInput > IDLE_MS
    const target = idle ? SLEEP_LEVEL : 1
    if (target === this.sleepTarget) return
    this.sleepTarget = target
    // 잠들 때는 4초에 걸쳐 서서히, 깨어날 때는 0.6초 만에 부드럽게
    this.applyGain(idle ? 4 : 0.6)
  }

  /** timeConstant 초 규모로 게인을 목표치까지 부드럽게 옮긴다 */
  private applyGain(timeConstant: number) {
    const ctx = audio.ctx
    const bus = this.bus
    if (!ctx || !bus) return
    const enabled = this.wantPlaying && audioConfig.bgm && !this.muted && !this.hidden
    const target = enabled ? this.sleepTarget : 0
    if (Math.abs(target - this.appliedGain) < 0.001) return
    this.appliedGain = target
    try {
      bus.gain.setTargetAtTime(target, ctx.currentTime, Math.max(0.05, timeConstant))
    } catch {
      bus.gain.value = target
    }
  }

  private wake() {
    this.lastInput = Date.now()
    if (this.sleepTarget !== 1) {
      this.sleepTarget = 1
      this.applyGain(0.4)
    }
  }

  private attachListeners() {
    if (this.listenersAttached || typeof window === 'undefined') return
    this.listenersAttached = true
    const wake = () => this.wake()
    const events = ['pointerdown', 'touchstart', 'keydown', 'wheel'] as const
    for (const ev of events) window.addEventListener(ev, wake, { passive: true })
    document.addEventListener('visibilitychange', () => {
      // 탭이 가려지면 소리도 재우고, 돌아오면 이어서
      this.hidden = document.visibilityState === 'hidden'
      if (this.hidden) {
        this.stopTimer()
        this.applyGain(0.4)
      } else {
        this.wake()
        this.maybeStartTimer()
      }
    })
  }
}

export const bgm = new Bgm()

/** 설정 패널에서 BGM 을 켜고 끌 때 즉시 반영된다 */
onAudioConfigChange(() => bgm.syncConfig())
