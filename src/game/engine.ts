import { BRANCHES, SHOP, SPECIES, STAFF, TRACKS } from './data'
import type { Species } from './data'
import { sfx } from './audio'
import { bgm } from './bgm'
import { EventDirector } from './events'
import { funnelTotals, normalizeFunnel, type FunnelSource } from './funnel'
import { gallery } from './gallery'
import { feverLine, spotLine } from './dialogues'
import { pickAccessoryForCat, type AccessoryId } from './costumes'
import {
  MISSIONS_PER_SET,
  bumpMissions,
  claimMission,
  createMissionSave,
  missionTitle,
  normalizeMissionSave,
  reachMission,
  type MissionContext,
  type MissionKind,
  type MissionSave,
} from './missions'

export const SAVE_KEY = 'cat-photo-studio-tycoon-v1'

export interface DexEntry { count: number; firstAt: number }

export interface SaveState {
  v: number
  coins: number
  totalEarned: number
  photos: number
  camLv: number
  lightLv: number
  zoneLv: number
  decorLv: number
  staff: Record<string, boolean>
  branchLv: number
  dex: Record<string, DexEntry>
  shop: Record<string, number>
  shopOwned: Record<string, boolean>
  muted: boolean
  feverEnd: number
  feverReady: number
  spawned: number
  createdAt: number
  savedAt: number
  tutorial: Record<string, boolean>
  /** 오늘의 사진관 미션 — 3개 세트의 진행도·보상 수령 기록 (missions.ts) */
  missions: MissionSave
  /** 여권 퀴즈 정답/오답 수 · 긴급 손님 응대 성공 수 (events.ts) */
  quiz: { correct: number; wrong: number; urgent: number }
  /** 연화사진관 여권 가이드로 나간 클릭 수 — 자리별 (funnel.ts, 상점 클릭 집계와 같은 저장소) */
  funnel: Record<FunnelSource, number>
}

export function defaultState(): SaveState {
  const now = Date.now()
  return {
    v: 1,
    coins: 0,
    totalEarned: 0,
    photos: 0,
    camLv: 0,
    lightLv: 0,
    zoneLv: 0,
    decorLv: 0,
    staff: { recep: false, shooter: false, retouch: false, print: false },
    branchLv: 0,
    dex: {},
    shop: {},
    shopOwned: {},
    muted: false,
    feverEnd: 0,
    feverReady: 0,
    spawned: 0,
    createdAt: now,
    savedAt: now,
    tutorial: {},
    missions: createMissionSave(1),
    quiz: { correct: 0, wrong: 0, urgent: 0 },
    funnel: normalizeFunnel(null),
  }
}

export function loadState(): SaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw)
    const base = defaultState()
    const s: SaveState = { ...base, ...parsed }
    s.staff = { ...base.staff, ...(parsed.staff || {}) }
    s.dex = parsed.dex || {}
    s.shop = parsed.shop || {}
    s.shopOwned = parsed.shopOwned || {}
    s.tutorial = parsed.tutorial || {}
    s.coins = Number(s.coins) || 0
    s.camLv = Math.min(3, Math.max(0, Number(s.camLv) || 0))
    s.lightLv = Math.min(2, Math.max(0, Number(s.lightLv) || 0))
    s.zoneLv = Math.min(2, Math.max(0, Number(s.zoneLv) || 0))
    s.decorLv = Math.min(2, Math.max(0, Number(s.decorLv) || 0))
    s.branchLv = Math.min(3, Math.max(0, Number(s.branchLv) || 0))
    // 미션 진행도는 같은 날 새로고침해도 유지되고, 날이 바뀌면 새 세트가 온다
    s.missions = normalizeMissionSave(parsed.missions, {
      branchLv: s.branchLv,
      dexCount: Object.keys(s.dex).length,
      speciesTotal: SPECIES.length,
    })
    s.quiz = {
      correct: Math.max(0, Number(parsed.quiz && parsed.quiz.correct) || 0),
      wrong: Math.max(0, Number(parsed.quiz && parsed.quiz.wrong) || 0),
      urgent: Math.max(0, Number(parsed.quiz && parsed.quiz.urgent) || 0),
    }
    s.funnel = normalizeFunnel(parsed.funnel)
    return s
  } catch {
    return defaultState()
  }
}

export function saveState(s: SaveState) {
  try {
    s.savedAt = Date.now()
    localStorage.setItem(SAVE_KEY, JSON.stringify(s))
  } catch {
    /* storage blocked: keep playing in memory */
  }
}

export const CAM_MULT = [1, 2.2, 4.5, 9]
export const LIGHT_MULT = [1, 1.6, 2.4]
export const ZONE_MULT = [1, 1.5, 2.2]

/** 초반 사진 단가 보너스 — 첫 업그레이드 전까지 찍는 맛을 살린다 */
export const EARLY_BOOST = 1.4
/** 오프라인 방치 보상: 1분 이상 자리를 비웠을 때만, 최대 8시간까지 */
export const OFFLINE_MIN_SEC = 60
export const OFFLINE_MAX_SEC = 8 * 60 * 60
/** 방치 중에는 실제 플레이 속도의 12%만큼만 일한다(하룻밤 ≈ 한 시간 플레이 분량) */
export const OFFLINE_EFFICIENCY = 0.12
/** 촬영냥이 한 장을 찍는 데 걸리는 시간(초) — 방치 수익 계산 기준 */
export const SHOT_INTERVAL = 1.9
/** 연속 촬영 콤보가 끊기는 시간(ms) — 이 안에 다시 찍으면 콤보가 쌓인다 */
export const COMBO_WINDOW_MS = 1600
/** 화면에 동시에 보이는 토스트 최대 수 — 넘으면 오래된 것부터 사라진다 */
export const MAX_TOASTS = 2

export interface OfflineReport {
  /** 보상이 계산된 시간(초, 최대 8시간으로 잘림) */
  seconds: number
  coins: number
  photos: number
  /** 실제로 자리를 비운 시간(초) — 8시간 캡에 걸렸는지 표시용 */
  away: number
}

export const fmtDuration = (sec: number) => {
  const v = Math.max(0, Math.floor(sec))
  const h = Math.floor(v / 3600)
  const m = Math.floor((v % 3600) / 60)
  if (h > 0) return m > 0 ? `${h}시간 ${m}분` : `${h}시간`
  if (m > 0) return `${m}분`
  return `${v}초`
}

export type CatPhase = 'enter' | 'queue' | 'toSeat' | 'sit' | 'toRetouch' | 'retouch' | 'toPrint' | 'print' | 'leave' | 'gone'

export interface Waypoint { x: number; y: number }

export interface Cat {
  uid: number
  sp: Species
  x: number
  y: number
  facing: 1 | -1
  phase: CatPhase
  slot: number
  path: Waypoint[]
  wait: number
  walkT: number
  blinkT: number
  blink: number
  happy: number
  bubble: { text: string; until: number } | null
  scale: number
  seatedAt: number
  patience: number
  photoFlash: number
  /** 스폰 때 40% 확률로 뽑힌 소품 (12월에는 산타모자·목도리 우선) */
  accessory: AccessoryId | null
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  kind: 'heart' | 'star' | 'coin' | 'sparkle' | 'confetti'
  size: number
  rot: number
  vr: number
  color: string
  gravity: number
}

export interface FloatText {
  x: number
  y: number
  text: string
  life: number
  max: number
  color: string
  size: number
}

export interface Toast { id: number; title: string; sub?: string }

/** 연속 촬영 콤보 배지에 넘기는 한 번의 촬영 기록 */
export interface ComboFx {
  /** 촬영마다 1씩 오르는 일련번호 — App 이 이 값이 바뀌면 배지를 다시 띄운다 */
  seq: number
  /** 이번 촬영의 콤보 수 */
  n: number
  /** 이번 촬영에 함께 터진 보너스 코인 (0이면 보너스 없음) */
  bonus: number
  /** 보너스 비율 (0 / 0.2 / 0.5) */
  pct: number
  at: number
}

/** 도어벨이 겹치지 않도록 두 번 울리는 최소 간격(ms) */
export const DOORBELL_MIN_MS = 1200

export const SEAT = { x: 303, y: 326 }
export const DOOR = { x: 42, y: 266 }
const RETOUCH = { x: 238, y: 500 }
const PRINT = { x: 326, y: 626 }
export const queueSlot = (i: number) => ({ x: 42 + i * 33, y: 496 + (i % 2) * 2 })
const MAX_QUEUE = 5

export class Game {
  state: SaveState
  cats: Cat[] = []
  particles: Particle[] = []
  floats: FloatText[] = []
  time = 0
  flash = 0
  feverGlow = 0
  spawnTimer = 0.6
  shootTimer = 0
  shotBeat = 0
  golden: { x: number; y: number; dir: 1 | -1; t: number } | null = null
  toasts: Toast[] = []
  /** 여권사진 미니 퀴즈 · 긴급 손님 이벤트 */
  events = new EventDirector({
    tapValue: () => this.tapValue,
    muted: () => this.state.muted,
    photos: () => this.state.photos,
    grant: (coins, kind) => this.grantEventCoins(coins, kind),
    toast: (title, sub) => this.pushToast(title, sub),
    cutFever: (ms) => this.cutFever(ms),
    record: (kind) => this.recordEvent(kind),
  })
  /** 셔터 예열 게이지(0~1) — 손님이 없을 때 탭하면 차오른다 */
  warm = 0
  /** 이번에 열 때 지급된 오프라인 방치 보상 */
  offlineReport: OfflineReport | null = null
  /** 연속 촬영 콤보 — 셔터 효과음이 반음씩 올라간다 */
  combo = 0
  /** 화면에 띄울 콤보 배지의 마지막 기록 (App 이 읽는다) */
  comboFx: ComboFx | null = null
  /** 콤보 배지 일련번호 — 값이 바뀔 때마다 App 이 배지를 다시 띄운다 */
  comboSeq = 0
  /** 마지막 도어벨 시각 — 스폰이 몰려도 1.2초에 한 번만 울린다 */
  private lastDoorbellAt = 0
  private lastShotAt = 0
  dirty = false
  lastSave = 0
  private toastId = 1
  private uid = 1

  constructor() {
    this.state = loadState()
    this.offlineReport = this.collectOffline()
    this.seedCats()
    this.applyShopVisuals()
    this.events.hydrate(this.state.quiz)
    // 저장된 설정을 오디오에 먼저 반영해 둔다 (BGM 은 첫 터치 뒤에 시작된다)
    bgm.setBranch(this.state.branchLv)
    bgm.setMuted(this.state.muted)
    if (this.offlineReport) {
      const r = this.offlineReport
      this.pushToast(
        `자리를 비운 사이 촬영냥이 ${r.photos}장을 찍었사옵니다`,
        `${fmtDuration(r.seconds)} · +${this.fmt(r.coins)} 코인`,
      )
    }
  }

  /** 손님 종류 가중 평균 사진값(업그레이드 배율 제외) */
  private avgReward() {
    const total = SPECIES.reduce((a, s) => a + s.weight, 0)
    if (total <= 0) return 0
    const sum = SPECIES.reduce((a, s) => a + s.reward * s.weight, 0)
    return sum / total
  }

  /** 자리를 비우지 않고 놀았을 때의 초당 수익(촬영냥 기준) */
  get idlePerSecond() {
    const s = this.state
    if (!s.staff.shooter) return 0
    const per = this.avgReward() * this.mult + (s.staff.print ? 2 : 0)
    return per / SHOT_INTERVAL
  }

  /**
   * 마지막 저장 시각과 지금의 차이로 오프라인 수익을 계산한다.
   * 저장 기록이 없거나 1분 미만이면 지급하지 않고, 8시간을 넘기면 8시간까지만 인정한다.
   */
  private collectOffline(): OfflineReport | null {
    const savedAt = Number(this.state.savedAt)
    if (!Number.isFinite(savedAt) || savedAt <= 0) return null
    const away = (Date.now() - savedAt) / 1000
    if (!Number.isFinite(away) || away < OFFLINE_MIN_SEC) return null
    const seconds = Math.min(away, OFFLINE_MAX_SEC)
    const rate = this.idlePerSecond
    if (!Number.isFinite(rate) || rate <= 0) return null
    const coins = Math.floor(rate * seconds * OFFLINE_EFFICIENCY)
    if (coins < 1) return null
    const photos = Math.max(1, Math.floor((seconds / SHOT_INTERVAL) * OFFLINE_EFFICIENCY))
    this.state.coins += coins
    this.state.totalEarned += coins
    this.state.photos += photos
    this.dirty = true
    // 지금 바로 저장해야 새로고침해도 같은 보상이 두 번 들어가지 않는다
    saveState(this.state)
    return { seconds, coins, photos, away }
  }

  /** 첫 업그레이드 전에는 사진 단가를 조금 더 쳐준다 */
  get earlyBonus() {
    const s = this.state
    const lv = s.camLv + s.lightLv + s.zoneLv + s.decorLv
    return lv === 0 ? EARLY_BOOST : 1
  }

  /** 업그레이드 탭 안내 배지를 이미 봤다면 다시 띄우지 않는다 */
  seenUpgradeHint() {
    if (this.state.tutorial.upHintSeen) return
    this.state.tutorial.upHintSeen = true
    this.dirty = true
  }

  private seedCats() {
    const now = Date.now()
    // 첫 3초의 훅: 손님 세 분이 발 디딜 틈 없이 들어온다
    for (let i = 0; i < 3; i++) {
      const cat = this.makeCat(0)
      cat.x = 26 - i * 12
      cat.y = 262 + i * 5
      cat.slot = 0
      cat.phase = 'enter'
      cat.path = this.routeFromDoor(0)
      cat.wait = i * 0.5
      this.say(cat, spotLine(cat.sp.id, 'enter'), 7000 + i * 1200)
      this.cats.push(cat)
    }
    // 줄을 미리 세워 두고, 첫 손님은 바로 자리로
    this.cats[0].phase = 'queue'
    this.cats[1].phase = 'queue'
    this.cats[2].phase = 'queue'
    this.renumberQueue()
    this.cats[0].phase = 'sit'
    this.cats[0].path = []
    this.cats[0].slot = -1
    this.cats[0].x = SEAT.x
    this.cats[0].y = SEAT.y
    this.cats[0].facing = -1
    this.renumberQueue()
    this.spawnTimer = 2.6
  }

  private makeCat(forceSlot?: number): Cat {
    const total = SPECIES.reduce((a, s) => a + s.weight, 0)
    let r = Math.random() * total
    let sp = SPECIES[0]
    for (const s of SPECIES) {
      r -= s.weight
      if (r <= 0) { sp = s; break }
    }
    const slot = forceSlot ?? this.freeSlot()
    this.state.spawned += 1
    return {
      uid: this.uid++,
      sp,
      x: DOOR.x,
      y: DOOR.y,
      facing: 1,
      phase: 'enter',
      slot,
      path: [],
      wait: 0,
      walkT: Math.random() * 4,
      blinkT: 1.5 + Math.random() * 3,
      blink: 0,
      happy: 0,
      bubble: null,
      scale: 0.92 + Math.random() * 0.16,
      seatedAt: 0,
      patience: 0,
      photoFlash: 0,
      accessory: pickAccessoryForCat(),
    }
  }

  private freeSlot() {
    const used = new Set(this.cats.filter((c) => c.phase !== 'leave' && c.phase !== 'gone').map((c) => c.slot))
    for (let i = 0; i < MAX_QUEUE; i++) if (!used.has(i)) return i
    return MAX_QUEUE - 1
  }

  private routeFromDoor(slot: number): Waypoint[] {
    const q = queueSlot(slot)
    return [{ x: 46, y: 292 }, { x: 132, y: 306 }, { x: 150, y: 400 }, { x: 168, y: 478 }, { x: q.x, y: q.y }]
  }

  get mult() {
    const s = this.state
    const boss = BRANCHES[s.branchLv]?.mult ?? 1
    const staff = s.staff.retouch ? 1.25 : 1
    const pass = s.shopOwned.pass ? 2 : 1
    const fever = this.isFever ? 2 : 1
    return CAM_MULT[s.camLv] * LIGHT_MULT[s.lightLv] * ZONE_MULT[s.zoneLv] * boss * staff * pass * fever
  }

  get isFever() {
    return this.state.feverEnd > Date.now()
  }

  get tapValue() {
    const decorBonus = this.state.decorLv >= 2 ? 1 : 0
    return Math.max(1, Math.round((1 + decorBonus) * this.mult))
  }

  photoValue(sp: Species) {
    const extra = this.state.staff.print ? 2 : 0
    return Math.round(sp.reward * this.mult * this.earlyBonus) + extra
  }

  fmt(n: number) {
    const v = Math.floor(n)
    if (v < 10000) return v.toLocaleString('ko-KR')
    if (v < 1e8) {
      const m = v / 1e4
      return (m >= 100 ? Math.round(m).toLocaleString('ko-KR') : m.toFixed(1)) + '만'
    }
    return (v / 1e8).toFixed(2) + '억'
  }

  private earn(amount: number, x: number, y: number, kind: 'photo' | 'tap' = 'tap') {
    const gain = Math.max(1, Math.round(amount))
    this.state.coins += gain
    this.state.totalEarned += gain
    this.dirty = true
    this.pokeMissions('earn', gain)
    this.floats.push({
      x, y, text: '+' + this.fmt(gain), life: 0, max: kind === 'photo' ? 1.2 : 0.85,
      color: kind === 'photo' ? '#E4762F' : '#B98A4A', size: kind === 'photo' ? 16 : 11,
    })
    return gain
  }

  // ---- 오늘의 미션 ---------------------------------------------------------

  /** 미션 롤링에 쓰는 지금 상태 — 지점 단계와 만난 손님 수 */
  private missionCtx(): MissionContext {
    return {
      branchLv: this.state.branchLv,
      dexCount: Object.keys(this.state.dex).length,
      speciesTotal: SPECIES.length,
    }
  }

  /** 게임 이벤트를 미션 진행도로 옮기고, 이번에 달성한 미션이 있으면 알린다 */
  private pokeMissions(kind: MissionKind, amount: number, mode: 'add' | 'max' = 'add') {
    const save = this.state.missions
    if (!save) return
    const hit = mode === 'max' ? reachMission(save, kind, amount) : bumpMissions(save, kind, amount)
    this.dirty = true
    if (hit.length) {
      sfx.coin(this.state.muted)
      this.pushToast(
        '🎯 미션 달성! ' + missionTitle(hit[0]),
        `보상 ${this.fmt(hit[0].reward)} 코인 · 미션 알약을 눌러 수령하시오`,
      )
    }
  }

  /** 미션 보상 수령 — 받은 코인을 돌려준다. 세 개를 다 받으면 다음 세트로 바뀐다 */
  claimMissionReward(id: string): number {
    if (!this.state.missions) return 0
    const res = claimMission(this.state.missions, id, this.missionCtx())
    if (!res) {
      sfx.deny(this.state.muted)
      return 0
    }
    this.state.coins += res.reward
    this.state.totalEarned += res.reward
    if (res.next) this.state.missions = res.next
    this.dirty = true
    sfx.levelup(this.state.muted)
    this.burst(196, 330, 14, 'confetti')
    this.floats.push({
      x: 196, y: 316, text: '+' + this.fmt(res.reward) + ' 미션 보상', life: 0, max: 1.4,
      color: '#E4762F', size: 16,
    })
    this.pushToast('미션 보상 수령!', `+${this.fmt(res.reward)} 코인`)
    if (res.next) {
      this.pushToast(
        '새 미션 세트 도착!',
        `${MISSIONS_PER_SET}가지 미션에 다시 도전해 보시옵소서`,
      )
    }
    this.saveNow()
    return res.reward
  }

  // ---- 여권 퀴즈·긴급 손님 (events.ts) -------------------------------------

  /** 이벤트 보상 — 손님 머리 위로 코인·파티클이 튀고 누적 수익에 들어간다 */
  private grantEventCoins(coins: number, kind: 'quiz-right' | 'quiz-wrong' | 'urgent') {
    const seat = this.cats.find((c) => c.phase === 'sit')
    const x = seat ? seat.x : SEAT.x
    const y = (seat ? seat.y : SEAT.y) - 70
    this.earn(coins, x, y, 'photo')
    if (kind === 'quiz-wrong') {
      this.burst(x, y + 24, 5, 'heart')
    } else {
      this.burst(x, y + 20, kind === 'urgent' ? 16 : 9, 'confetti')
      this.burst(x, y + 8, 7, 'star')
      sfx.coin(this.state.muted)
    }
    this.dirty = true
  }

  /** 정답·긴급 성공 보너스 — 피버 쿨다운을 앞당긴다 */
  private cutFever(ms: number) {
    const now = Date.now()
    if (this.state.feverReady > now) {
      this.state.feverReady = Math.max(now, this.state.feverReady - ms)
      this.dirty = true
    }
  }

  private recordEvent(kind: 'correct' | 'wrong' | 'urgent') {
    if (kind === 'correct') this.state.quiz.correct += 1
    else if (kind === 'wrong') this.state.quiz.wrong += 1
    else this.state.quiz.urgent += 1
    this.dirty = true
  }

  say(cat: Cat, text: string, ms: number, force = false) {
    if (!force) {
      const now = Date.now()
      const active = this.cats.filter((c) => c !== cat && c.bubble && c.bubble.until > now).length
      if (active >= 2) return
    }
    cat.bubble = { text, until: Date.now() + ms }
  }

  pushToast(title: string, sub?: string) {
    // 같은 제목은 새로 쌓지 않고 기존 토스트를 갱신한다 — '셔터 예열 완료!' 연타로 상단이 가득 차지 않게
    const entry = { id: this.toastId++, title, sub }
    const same = this.toasts.findIndex((t) => t.title === title)
    if (same >= 0) this.toasts[same] = entry
    else this.toasts.push(entry)
    if (this.toasts.length > MAX_TOASTS) this.toasts.splice(0, this.toasts.length - MAX_TOASTS)
  }

  /** 퀴즈·긴급 손님 모달이 뜰 때처럼 화면을 비워야 할 때 남은 토스트를 모두 지운다 */
  clearToasts() {
    this.toasts = []
  }

  // ---- player actions ------------------------------------------------------

  tapScene(x: number, y: number) {
    if (!this.state.tutorial.welcome) {
      this.state.tutorial.welcome = true
      this.dirty = true
    }
    this.flash = Math.max(this.flash, 0.85)
    // 연속으로 찍을수록 셔터 소리가 반음씩 올라간다
    const combo = this.nextCombo()
    sfx.playComboShutter(combo, this.state.muted)
    const sitting = this.cats.find((c) => c.phase === 'sit')
    this.burst(x, y - 4, 3, 'sparkle')
    if (sitting) {
      const value = this.takePhoto(sitting, 1)
      this.awardCombo(combo, value, x, y)
    } else {
      // 손님이 없어도 셔터 예열 게이지가 차오른다 — 게이지가 가득 차면 보너스 한 장
      this.warm = Math.min(1, this.warm + 0.34)
      sfx.playWarmup(this.warm, this.state.muted)
      const gain = this.earn(this.tapValue, x, y - 10, 'tap')
      this.burst(x, y - 8, 2, 'coin')
      this.floats.push({
        x: SEAT.x, y: SEAT.y - 16,
        text: this.warm >= 1 ? '셔터 예열 완료!' : `셔터 예열 ${Math.round(this.warm * 100)}%`,
        life: 0, max: 0.9, color: this.warm >= 1 ? '#E4762F' : '#B98A4A', size: 10,
      })
      if (this.warm >= 1) {
        this.warm = 0
        this.earn(this.tapValue * 2, SEAT.x, SEAT.y - 26, 'tap')
        this.burst(SEAT.x, SEAT.y - 20, 5, 'sparkle')
        this.pushToast('셔터 예열 완료!', '다음 손님은 예열된 셔터로 바로 찰칵')
      }
      const q = this.cats.find((c) => c.phase === 'queue' || c.phase === 'enter')
      if (q) this.say(q, spotLine(q.sp.id, 'queue'), 1800)
      this.awardCombo(combo, gain, x, y)
    }
  }

  /**
   * 콤보 배지 기록 + 5·10콤보 보너스.
   * 5콤보마다 이번 촬영값의 20%(10콤보부터 50%)를 코인으로 더 주고,
   * 화면에는 `🔥 N COMBO!` 배지가 뜬다(App.tsx ComboBadge).
   */
  private awardCombo(combo: number, base: number, x: number, y: number) {
    const pct = combo >= 10 ? 0.5 : combo >= 5 ? 0.2 : 0
    let bonus = 0
    if (pct > 0 && combo % 5 === 0) {
      bonus = Math.max(1, Math.round(base * pct))
      this.state.coins += bonus
      this.state.totalEarned += bonus
      this.dirty = true
      this.floats.push({
        x, y: y - 30, text: `콤보 보너스 +${this.fmt(bonus)}`, life: 0, max: 1.2,
        color: '#E4762F', size: 13,
      })
      this.burst(x, y - 22, 8, 'coin')
      sfx.coin(this.state.muted)
    }
    this.comboSeq += 1
    this.comboFx = { seq: this.comboSeq, n: combo, bonus, pct, at: Date.now() }
    this.pokeMissions('combo', combo, 'max')
  }

  takePhoto(cat: Cat, ratio = 1, by: 'tap' | 'staff' = 'tap'): number {
    const value = Math.round(this.photoValue(cat.sp) * ratio)
    cat.happy = 1.8
    cat.photoFlash = 1
    this.say(cat, ratio < 1 ? '혼자 셀카로 찍었다냥' : spotLine(cat.sp.id, 'shoot'), 1700, true)
    this.earn(value, cat.x, cat.y - 60, 'photo')
    this.state.photos += 1
    // 사진첩 — 이번 컷을 폴라로이드로 남긴다 (새 손님·소품·피버 같은 순간은 반드시 담긴다)
    this.galleryShot(cat, by === 'staff' ? 'shooter' : ratio < 1 ? 'selfie' : 'shutter')
    this.dirty = true
    this.pokeMissions('shots', 1)
    this.flash = Math.max(this.flash, 0.95)
    this.burst(cat.x, cat.y - 48, 6, 'heart')
    this.burst(cat.x, cat.y - 42, 5, 'star')
    this.burst(cat.x, cat.y - 14, 3, 'coin')
    const entry = this.state.dex[cat.sp.id]
    if (!entry) {
      this.state.dex[cat.sp.id] = { count: 1, firstAt: Date.now() }
      const bonus = { common: 20, rare: 45, vip: 120 }[cat.sp.rarity]
      this.earn(bonus, cat.x + 12, cat.y - 74, 'photo')
      this.pushToast('도감 신규 등록! ' + cat.sp.name, '+' + this.fmt(bonus) + ' 코인 보상 · ' + cat.sp.dexNote)
      sfx.levelup(this.state.muted)
      this.pokeMissions('species', 1)
    } else {
      entry.count += 1
    }
    cat.phase = 'toRetouch'
    cat.seatedAt = 0
    cat.patience = 0
    cat.path = [{ x: 330, y: 404 }, { x: 318, y: 512 }, { x: RETOUCH.x, y: RETOUCH.y }]
    cat.wait = 0
    this.shotBeat = 1
    this.shootTimer = this.state.staff.shooter ? 1.9 : 0
    this.dirty = true
    this.advanceQueue()
    return value
  }

  /**
   * 사진첩 저장 — 촬영 순간의 품종·소품·포토존·피버 상태를 그대로 담는다.
   * 코스튬 팩의 cat.accessory(또는 acc)를 읽어 소품까지 사진에 남는다.
   */
  private galleryShot(cat: Cat, kind: 'shutter' | 'selfie' | 'shooter') {
    const s = this.state
    const worn = cat as Cat & { accessory?: string | null; acc?: string | null }
    const entry = gallery.capture({
      sp: cat.sp.id,
      acc: worn.accessory ?? worn.acc ?? null,
      zoneLv: s.zoneLv,
      lightLv: s.lightLv,
      decorLv: s.decorLv,
      branchLv: s.branchLv,
      backdrop: !!s.shopOwned.backdrop,
      fever: this.isFever,
      firstMeet: !s.dex[cat.sp.id],
      kind,
      at: Date.now(),
    })
    // 처음 사진첩이 열린 날 한 번만 — 도감 탭 안에 사진첩이 있다는 걸 알려 준다
    if (entry && !s.tutorial.album) {
      s.tutorial.album = true
      this.dirty = true
      this.pushToast('사진첩에 한 컷 담았다냥', '도감 탭의 사진첩에서 크게 볼 수 있다냥')
    }
    return entry
  }

  /** 이번 촬영의 콤보 번호(1부터) — COMBO_WINDOW_MS 안에 이어 찍으면 올라간다 */
  private nextCombo(): number {
    const now = Date.now()
    this.combo = now - this.lastShotAt <= COMBO_WINDOW_MS ? Math.min(30, this.combo + 1) : 1
    this.lastShotAt = now
    return this.combo
  }

  private advanceQueue() {
    const waiting = this.cats
      .filter((c) => c.phase === 'queue')
      .sort((a, b) => a.slot - b.slot)[0]
    if (waiting) {
      waiting.phase = 'toSeat'
      waiting.path = [{ x: 210, y: 520 }, { x: 322, y: 504 }, { x: 330, y: 404 }, { x: SEAT.x, y: SEAT.y }]
      waiting.slot = -1
      this.say(waiting, spotLine(waiting.sp.id, 'queue'), 2200, true)
      this.renumberQueue()
    }
  }

  private renumberQueue() {
    const q = this.cats.filter((c) => c.phase === 'queue').sort((a, b) => a.slot - b.slot)
    q.forEach((c, i) => {
      c.slot = i
      c.path = [{ x: queueSlot(i).x, y: queueSlot(i).y }]
    })
  }

  buyStaff(key: string) {
    const def = STAFF.find((s) => s.key === key)
    if (!def || this.state.staff[key]) return false
    if (this.state.coins < def.cost) {
      sfx.deny(this.state.muted)
      return false
    }
    this.state.coins -= def.cost
    this.state.staff[key] = true
    this.dirty = true
    this.saveNow()
    sfx.levelup(this.state.muted)
    this.pushToast(def.name + ' 출근 완료!', def.desc)
    if (key === 'shooter') this.shootTimer = 1.2
    if (key === 'recep') this.spawnTimer = Math.min(this.spawnTimer, 1.2)
    this.burst(200, 320, 10, 'confetti')
    return true
  }

  upgrade(track: 'cam' | 'light' | 'zone' | 'decor') {
    const s = this.state
    const lvKey = (track + 'Lv') as 'camLv' | 'lightLv' | 'zoneLv' | 'decorLv'
    const trackDef = TRACKS.find((t) => t.key === track)
    if (!trackDef) return false
    const next = s[lvKey] + 1
    if (next > trackDef.levels.length - 1) return false
    const cost = trackDef.levels[next].cost
    if (s.coins < cost) {
      sfx.deny(s.muted)
      return false
    }
    s.coins -= cost
    ;(s as unknown as Record<string, number>)[lvKey] = next
    this.dirty = true
    this.saveNow()
    this.flash = Math.max(this.flash, 0.5)
    sfx.upgrade(s.muted)
    this.burst(200, 340, 12, 'confetti')
    this.pokeMissions('upgrade', 1)
    return true
  }

  openBranch() {
    const s = this.state
    const next = s.branchLv + 1
    const def = BRANCHES[next]
    if (!def) return false
    if (s.coins < def.cost) {
      sfx.deny(s.muted)
      return false
    }
    s.coins -= def.cost
    s.branchLv = next
    this.dirty = true
    sfx.fanfare(s.muted)
    this.pushToast(def.name + ' 오픈!', def.desc)
    this.burst(200, 310, 28, 'confetti')
    this.flash = 1
    return true
  }

  /**
   * 연화사진관 여권 가이드 링크 클릭 집계 (4단계 유입 연결)
   * 새 창으로 나가기 전에 이 기기에만 세어 둔다. 저장은 상점 클릭 집계와 같은 localStorage.
   * 돌려주는 값은 자리별·전체 클릭 수 — 화면에 바로 보여 주기 위해서다.
   */
  funnelClick(source: FunnelSource) {
    this.state.funnel[source] = Math.max(0, Number(this.state.funnel[source]) || 0) + 1
    this.dirty = true
    this.saveNow()
    return funnelTotals(this.state.funnel)
  }

  /** 자리별 유입 클릭 수 합계 */
  get funnelClicks() {
    return funnelTotals(this.state.funnel)
  }

  shopClick(id: string) {
    const item = SHOP.find((i) => i.id === id)
    if (!item) return
    this.state.shop[id] = (this.state.shop[id] || 0) + 1
    this.saveNow()
    if (!this.state.shopOwned[id]) {
      this.state.shopOwned[id] = true
      this.applyShopVisuals()
    }
    this.dirty = true
    this.pushToast('테스트 버전이라 무료로 체험하실 수 있사옵니다!', item.effect + ' 활성화되었사옵니다')
    sfx.buy(this.state.muted)
    this.burst(200, 430, 12, 'confetti')
  }

  private applyShopVisuals() {
    if (this.state.shopOwned.gold && !this.golden) {
      this.golden = { x: 200, y: 566, dir: 1, t: 0 }
    }
  }

  startFever() {
    const now = Date.now()
    if (this.isFever || now < this.state.feverReady) return false
    this.state.feverEnd = now + 30000
    this.state.feverReady = now + 30000 + 45000
    this.dirty = true
    sfx.fever(this.state.muted)
    this.pushToast('바이럴 대박! 30초간 수익 2배', '지금은 찰칵찰칵 쏟아붓는 시간이옵니다')
    this.burst(200, 330, 26, 'confetti')
    this.pokeMissions('fever', 1)
    const fan = this.cats.find((c) => c.phase === 'sit') || this.cats[0]
    if (fan) this.say(fan, feverLine(), 2600, true)
    return true
  }

  saveNow() {
    saveState(this.state)
    this.dirty = false
    this.lastSave = Date.now()
  }

  toggleMute() {
    this.state.muted = !this.state.muted
    this.dirty = true
    bgm.setMuted(this.state.muted)
    if (!this.state.muted) sfx.coin(false)
  }

  reset() {
    // 링크 클릭 수는 게임 진행이 아니라 이 기기의 기록이라 초기화해도 남긴다
    const keptFunnel = normalizeFunnel(this.state.funnel)
    this.state = defaultState()
    this.state.funnel = keptFunnel
    this.cats = []
    this.particles = []
    this.floats = []
    this.toasts = []
    this.golden = null
    this.warm = 0
    this.combo = 0
    this.comboFx = null
    this.comboSeq = 0
    this.lastDoorbellAt = 0
    this.events.reset()
    gallery.clear()
    this.offlineReport = null
    this.spawnTimer = 0.4
    this.seedCats()
    this.dirty = true
    saveState(this.state)
    this.pushToast('사진관을 새로 열었사옵니다', '첫 손님 세 분이 벌써 들어오셨다냥')
  }

  feverLeft() {
    return Math.max(0, Math.ceil((this.state.feverEnd - Date.now()) / 1000))
  }

  feverCooldown() {
    return Math.max(0, Math.ceil((this.state.feverReady - Date.now()) / 1000))
  }

  nextBranch() {
    return BRANCHES[this.state.branchLv + 1]
  }

  // ---- loop ---------------------------------------------------------------

  burst(x: number, y: number, n: number, kind: Particle['kind']) {
    const colors = {
      heart: ['#F5818F', '#F7A6B0', '#E96B7C'],
      star: ['#F7D06B', '#FFE29B', '#F3B94B'],
      coin: ['#F5C243', '#FFD96B'],
      sparkle: ['#FFF6D8', '#FFE7A8', '#F9D98E'],
      confetti: ['#F79BA8', '#A8D8C4', '#A9CDE8', '#F8D98A', '#D3B9E8'],
    }[kind]
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 18 + Math.random() * 55
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (kind === 'heart' ? 40 : kind === 'confetti' ? 60 : 24),
        life: 0,
        max: 0.8 + Math.random() * 0.9,
        kind,
        size: 3 + Math.random() * 3.5,
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 6,
        color: colors[i % colors.length],
        gravity: kind === 'confetti' ? 95 : kind === 'coin' ? 70 : -14,
      })
    }
  }

  update(dt: number) {
    this.time += dt
    this.events.update(dt)
    const now = Date.now()
    const s = this.state
    this.flash = Math.max(0, this.flash - dt * 3.2)
    this.shotBeat = Math.max(0, this.shotBeat - dt * 2.4)
    if (!this.cats.some((c) => c.phase === 'sit')) this.warm = Math.max(0, this.warm - dt * 0.09)
    this.feverGlow = this.isFever ? Math.min(1, this.feverGlow + dt * 2) : Math.max(0, this.feverGlow - dt * 2)

    // BGM 편성·템포를 지점 단계와 피버 타임에 맞춘다 (내부에서 값이 같으면 아무 일도 하지 않는다)
    bgm.setBranch(s.branchLv)
    bgm.setFever(this.isFever)
    if (this.combo > 0 && now - this.lastShotAt > COMBO_WINDOW_MS) this.combo = 0

    const active = this.cats.filter((c) => c.phase !== 'leave' && c.phase !== 'gone').length
    const maxCats = 8 + s.branchLv + (s.staff.recep ? 1 : 0)
    this.spawnTimer -= dt
    const waitingCount = this.cats.filter((c) => c.phase === 'queue' || c.phase === 'enter').length
    if (this.spawnTimer <= 0 && active < maxCats && waitingCount < MAX_QUEUE) {
      const cat = this.makeCat()
      cat.path = this.routeFromDoor(cat.slot)
      if (Math.random() < 0.7) {
        this.say(cat, spotLine(cat.sp.id, 'enter'), 3200)
      }
      this.cats.push(cat)
      // 도어벨 스로틸 — 3호점+접수냥처럼 손님이 몰릴 때 딩동이 겹치지 않게 1.2초에 한 번만
      if (now - this.lastDoorbellAt >= DOORBELL_MIN_MS) {
        this.lastDoorbellAt = now
        sfx.playDoorbell(s.muted)
      }
      if (Math.random() < 0.3) sfx.meow(s.muted)
      const base = 2.35 - s.branchLv * 0.22
      this.spawnTimer = Math.max(1.1, base) * (s.staff.recep ? 0.62 : 1) * (0.8 + Math.random() * 0.5)
    }

    for (const cat of this.cats) {
      cat.walkT += dt * (cat.phase === 'queue' ? 0.5 : 1)
      cat.blinkT -= dt
      if (cat.blinkT <= 0) {
        cat.blink = 1
        cat.blinkT = 2 + Math.random() * 3.6
      }
      cat.blink = Math.max(0, cat.blink - dt * 3.2)
      cat.happy = Math.max(0, cat.happy - dt)
      cat.photoFlash = Math.max(0, cat.photoFlash - dt * 2)
      if (cat.bubble && cat.bubble.until < now) cat.bubble = null

      if (cat.phase === 'enter') {
        cat.wait = Math.max(0, cat.wait - dt)
      }

      if (cat.path.length) {
        const target = cat.path[0]
        const dx = target.x - cat.x
        const dy = target.y - cat.y
        const d = Math.hypot(dx, dy)
        const speed = cat.phase === 'leave' ? 108 : cat.phase === 'toSeat' ? 136 : 88
        if (d < 1.6) {
          cat.x = target.x
          cat.y = target.y
          cat.path.shift()
          if (!cat.path.length) this.arrive(cat)
        } else {
          const step = Math.min(d, speed * dt)
          cat.x += (dx / d) * step
          cat.y += (dy / d) * step
          if (Math.abs(dx) > 2) cat.facing = dx > 0 ? 1 : -1
        }
      }

      if (cat.phase === 'sit') {
        cat.patience += dt
        cat.y = SEAT.y
        if (cat.patience > 6 && !s.staff.shooter && Math.random() < dt * 0.45) {
          this.say(cat, '찍어주라냥! 기다린다냥', 2200)
        }
        // 방치해도 막히지 않게, 아주 오래 기다린 손님은 셀카로 반값 촬영
        if (cat.patience > 22) {
          this.takePhoto(cat, 0.5)
        }
      }
      if (cat.phase === 'retouch') {
        cat.wait -= dt
        if (cat.wait <= 0) {
          cat.phase = 'toPrint'
          cat.path = [{ x: 268, y: 588 }, { x: 314, y: 620 }, { x: PRINT.x, y: PRINT.y }]
        }
      } else if (cat.phase === 'print') {
        cat.wait -= dt
        if (cat.wait <= 0) {
          cat.phase = 'leave'
          cat.path = [{ x: 210, y: 604 }, { x: 160, y: 486 }, { x: 148, y: 300 }, { x: DOOR.x - 10, y: DOOR.y - 4 }]
        }
      }
    }

    const seatBusy = this.cats.some((c) => c.phase === 'sit' || c.phase === 'toSeat')
    if (!seatBusy) this.advanceQueue()

    if (s.staff.shooter) {
      this.shootTimer -= dt
      if (this.shootTimer <= 0) {
        const sitting = this.cats.find((c) => c.phase === 'sit')
        if (sitting) this.takePhoto(sitting, 1, 'staff')
        else this.shootTimer = 0.7
      }
    }

    if (this.golden) {
      const g = this.golden
      g.t += dt
      g.x += g.dir * 15 * dt
      if (g.x > 336) { g.dir = -1; g.x = 336 }
      if (g.x < 160) { g.dir = 1; g.x = 160 }
      if (Math.random() < dt * 1.1) {
        this.particles.push({
          x: g.x + (Math.random() - 0.5) * 18, y: 566 - Math.random() * 24,
          vx: 0, vy: -10, life: 0, max: 0.9, kind: 'sparkle', size: 2.4,
          rot: 0, vr: 0, color: '#FFE7A6', gravity: -8,
        })
      }
    }

    for (const p of this.particles) {
      p.life += dt
      p.vy += p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
    }
    this.particles = this.particles.filter((p) => p.life < p.max)
    for (const f of this.floats) {
      f.life += dt
      f.y -= 26 * dt
    }
    this.floats = this.floats.filter((f) => f.life < f.max)
    this.cats = this.cats.filter((c) => c.phase !== 'gone')

    if (s.feverEnd && now > s.feverEnd + 1200) {
      s.feverEnd = 0
      this.dirty = true
    }
    if (this.dirty && now - this.lastSave > 1200) {
      saveState(s)
      this.dirty = false
      this.lastSave = now
    }
  }

  private arrive(cat: Cat) {
    const now = Date.now()
    if (cat.phase === 'enter') {
      cat.phase = 'queue'
      cat.facing = 1
      return
    }
    if (cat.phase === 'toSeat') {
      cat.phase = 'sit'
      if (this.state.staff.shooter) this.shootTimer = Math.max(this.shootTimer, 1.5)
      cat.facing = -1
      cat.seatedAt = now
      cat.patience = 0
      sfx.playPurr(this.state.muted)
      this.say(cat, spotLine(cat.sp.id, 'seat'), 2400, true)
      return
    }
    if (cat.phase === 'toRetouch') {
      cat.phase = 'retouch'
      cat.wait = 0.8
      cat.facing = 1
      this.say(cat, spotLine(cat.sp.id, 'retouch'), 2400)
      sfx.playRetouch(this.state.muted)
      return
    }
    if (cat.phase === 'toPrint') {
      cat.phase = 'print'
      cat.wait = 0.75
      cat.facing = 1
      this.say(cat, spotLine(cat.sp.id, 'print'), 2400)
      sfx.playPrint(this.state.muted)
      return
    }
    if (cat.phase === 'leave') {
      cat.phase = 'gone'
    }
  }
}

export const game = new Game()
