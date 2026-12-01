import { BRANCHES, SHOP, SPECIES, STAFF, TRACKS } from './data'
import type { Species } from './data'
import { sfx } from './audio'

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
  dirty = false
  lastSave = 0
  private toastId = 1
  private uid = 1

  constructor() {
    this.state = loadState()
    this.seedCats()
    this.applyShopVisuals()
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
      this.say(cat, cat.sp.requests[0], 7000 + i * 1200)
      this.cats.push(cat)
    }
    // 줄을 미리 세워 두고, 첫 손님은 바로 자리로
    this.cats[0].phase = 'queue'
    this.cats[1].phase = 'queue'
    this.cats[2].phase = 'queue'
    this.renumberQueue()
    this.cats[0].phase = 'toSeat'
    this.cats[0].path = [{ x: 210, y: 520 }, { x: 322, y: 504 }, { x: 330, y: 404 }, { x: SEAT.x, y: SEAT.y }]
    this.cats[0].slot = -1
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
    return Math.round(sp.reward * this.mult) + extra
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
    this.floats.push({
      x, y, text: '+' + this.fmt(gain), life: 0, max: kind === 'photo' ? 1.2 : 0.85,
      color: kind === 'photo' ? '#E4762F' : '#B98A4A', size: kind === 'photo' ? 16 : 11,
    })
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
    this.toasts.push({ id: this.toastId++, title, sub })
    if (this.toasts.length > 3) this.toasts.shift()
  }

  // ---- player actions ------------------------------------------------------

  tapScene(x: number, y: number) {
    if (!this.state.tutorial.welcome) {
      this.state.tutorial.welcome = true
      this.dirty = true
    }
    this.flash = Math.max(this.flash, 0.85)
    sfx.shutter(this.state.muted)
    const sitting = this.cats.find((c) => c.phase === 'sit')
    this.burst(x, y - 4, 3, 'sparkle')
    if (sitting) {
      this.takePhoto(sitting, 1)
    } else {
      this.earn(this.tapValue, x, y - 10, 'tap')
      this.burst(x, y - 8, 2, 'coin')
      const q = this.cats.find((c) => c.phase === 'queue' || c.phase === 'enter')
      if (q) this.say(q, q.sp.requests[0], 1800)
    }
  }

  takePhoto(cat: Cat, ratio = 1) {
    const value = Math.round(this.photoValue(cat.sp) * ratio)
    cat.happy = 1.8
    cat.photoFlash = 1
    this.say(cat, ratio < 1 ? '혼자 셀카로 찍었다냥' : '찰칵! 잘 나왔다냥', 1700, true)
    this.earn(value, cat.x, cat.y - 60, 'photo')
    this.state.photos += 1
    this.dirty = true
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
  }

  private advanceQueue() {
    const waiting = this.cats
      .filter((c) => c.phase === 'queue')
      .sort((a, b) => a.slot - b.slot)[0]
    if (waiting) {
      waiting.phase = 'toSeat'
      waiting.path = [{ x: 210, y: 520 }, { x: 322, y: 504 }, { x: 330, y: 404 }, { x: SEAT.x, y: SEAT.y }]
      waiting.slot = -1
      this.say(waiting, waiting.sp.requests[0], 2200, true)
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
    if (!this.state.muted) sfx.coin(false)
  }

  reset() {
    this.state = defaultState()
    this.cats = []
    this.particles = []
    this.floats = []
    this.toasts = []
    this.golden = null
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
    const now = Date.now()
    const s = this.state
    this.flash = Math.max(0, this.flash - dt * 3.2)
    this.shotBeat = Math.max(0, this.shotBeat - dt * 2.4)
    this.feverGlow = this.isFever ? Math.min(1, this.feverGlow + dt * 2) : Math.max(0, this.feverGlow - dt * 2)

    const active = this.cats.filter((c) => c.phase !== 'leave' && c.phase !== 'gone').length
    const maxCats = 8 + s.branchLv + (s.staff.recep ? 1 : 0)
    this.spawnTimer -= dt
    const waitingCount = this.cats.filter((c) => c.phase === 'queue' || c.phase === 'enter').length
    if (this.spawnTimer <= 0 && active < maxCats && waitingCount < MAX_QUEUE) {
      const cat = this.makeCat()
      cat.path = this.routeFromDoor(cat.slot)
      if (Math.random() < 0.7) {
        this.say(cat, cat.sp.requests[Math.floor(Math.random() * cat.sp.requests.length)], 3200)
      }
      this.cats.push(cat)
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
        if (sitting) this.takePhoto(sitting)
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
      this.say(cat, cat.sp.requests[0], 2400, true)
      return
    }
    if (cat.phase === 'toRetouch') {
      cat.phase = 'retouch'
      cat.wait = 0.8
      cat.facing = 1
      return
    }
    if (cat.phase === 'toPrint') {
      cat.phase = 'print'
      cat.wait = 0.75
      cat.facing = 1
      return
    }
    if (cat.phase === 'leave') {
      cat.phase = 'gone'
    }
  }
}

export const game = new Game()
