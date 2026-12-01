/**
 * gallery.ts — 고양이 폴라로이드 사진첩(스페셜 앨범)
 *
 * · 외부 이미지 파일 0개 / 유료 API 0개: 폴라로이드 카드도, 사진 속 스튜디오도 Canvas 2D 벡터로만 그린다.
 * · 저장은 localStorage('cat-photo-studio-gallery-v1') 한 곳뿐. 최대 MAX_PHOTOS(16)장을 넘기면
 *   잠그지 않은 가장 오래된 컷부터 조용히 밀어내고, 잠근 컷(locked)은 어떤 경우에도 지우지 않는다.
 * · 한 장에는 촬영 시각·지점·포토존, 그때 착용한 소품, 품종, 그 순간에 맞춘 한 줄 코멘트가 함께 남는다.
 * · drawCat()을 그대로 재사용하므로 품종·무늬·표정이 게임 화면과 똑같고, 소품은 이 파일의 미니 일러스트로 얹는다.
 */
import { BRANCHES, speciesById, type Species } from './data'
import { drawCat } from './drawCats'

export const GALLERY_KEY = 'cat-photo-studio-gallery-v1'
export const MAX_PHOTOS = 16
/** 폴라로이드 카드의 논리 크기 — 렌더러는 이 좌표계로 그린 뒤 폭에 맞춰 배율만 바꾼다 */
export const POLAROID_W = 300
export const POLAROID_H = 372
/** 평범한 컷이 자동 저장되는 최소 간격(ms) — 특별한 컷은 이 제한을 받지 않는다 */
export const ORDINARY_GAP_MS = 30000

export type ShotKind = 'shutter' | 'selfie' | 'shooter' | 'event' | 'manual'

/** 촬영 순간의 상태. engine.takePhoto()가 이 모양으로 넘겨 준다. */
export interface ShotInput {
  sp: string
  acc?: string | null
  zoneLv?: number
  lightLv?: number
  decorLv?: number
  branchLv?: number
  backdrop?: boolean
  fever?: boolean
  /** 이번 촬영으로 처음 만난 품종인지 */
  firstMeet?: boolean
  kind?: ShotKind
  at?: number
}

export interface PhotoEntry {
  id: string
  /** 촬영 시각(ms) */
  at: number
  /** 품종 id (data.ts SPECIES) */
  sp: string
  /** 착용 소품 id (costumes 팩의 AccessoryId와 같은 문자열) */
  acc: string | null
  zoneLv: number
  lightLv: number
  decorLv: number
  branchLv: number
  backdrop: boolean
  fever: boolean
  firstMeet: boolean
  kind: ShotKind
  /** 카드 기울기(도) — 폴라로이드를 책상에 흩뿌린 느낌 */
  tilt: number
  facing: 1 | -1
  locked: boolean
  /** 새 손님·소품·피버처럼 눈에 띄는 컷이면 별 배지가 붙는다 */
  special: boolean
  seed: number
  note: string
}

export const ACC_LABELS: Record<string, string> = {
  santaHat: '산타모자',
  scarf: '목도리',
  beret: '베레모',
  ribbon: '리본',
  glasses: '동그란 안경',
  bowtie: '나비넥타이',
  bowtieCheck: '체크 나비넥타이',
}

export const ZONE_NAMES = ['여권 부스', '증명실', '프로필실'] as const

export const zoneName = (lv: number) => ZONE_NAMES[clampInt(lv, 0, ZONE_NAMES.length - 1)]

/** 앨범에서 별 배지가 붙는 '기념할 만한 컷' — 새 손님·피버·이벤트·VIP */
export const isStarShot = (p: Pick<PhotoEntry, 'sp' | 'fever' | 'firstMeet' | 'kind'>) =>
  !!(p.fever || p.firstMeet || p.kind === 'event' || p.sp === 'vip_crown' || p.sp === 'vip_shades')
export const accLabel = (id: string | null | undefined) => (id ? ACC_LABELS[id] ?? id : '')
export const branchName = (lv: number) => (BRANCHES[clampInt(lv, 0, BRANCHES.length - 1)] ?? BRANCHES[0]).name
export const branchShort = (lv: number) => (BRANCHES[clampInt(lv, 0, BRANCHES.length - 1)] ?? BRANCHES[0]).short

/* ------------------------------------------------------------------ helpers */

const TAU = Math.PI * 2
const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, -apple-system, sans-serif'
const font = (size: number, weight = 700) => `${weight} ${size}px ${FONT}`

function clampInt(v: number, lo: number, hi: number) {
  const n = Math.floor(Number.isFinite(v) ? v : 0)
  return Math.max(lo, Math.min(hi, n))
}

/** 시드(정수) → 0~1 난수. 같은 사진은 다시 그려도 같은 기울기·문구를 유지한다. */
function rnd(seed: number) {
  let x = Math.imul(seed | 0, 0x27d4eb2d) ^ 0x9e3779b9
  x ^= x >>> 15
  x = Math.imul(x, 0x2545f491)
  x ^= x >>> 13
  return (x >>> 0) / 4294967296
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU)
}

function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot = 0, inner = 0.44) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2 + rot
    const rad = i % 2 === 0 ? r : r * inner
    const px = x + Math.cos(a) * rad
    const py = y + Math.sin(a) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function heartPath(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath()
  ctx.moveTo(x, y + s * 0.62)
  ctx.bezierCurveTo(x - s * 1.16, y - s * 0.3, x - s * 0.5, y - s * 1.06, x, y - s * 0.34)
  ctx.bezierCurveTo(x + s * 0.5, y - s * 1.06, x + s * 1.16, y - s * 0.3, x, y + s * 0.62)
  ctx.closePath()
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 2026.12.01 21:52 */
export function stamp(at: number) {
  const d = new Date(at)
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/* ------------------------------------------------------------- 한 줄 코멘트 */

const ACC_LINES: Record<string, string[]> = {
  santaHat: ['산타모자 쓰고 여권사진 찰칵!', '산타모자 각도까지 완벽하다냥', '모자 끝 방울이 살짝 흔들렸다냥'],
  scarf: ['목도리 두르고 겨울 손님 완벽하다냥', '목도리 술까지 살랑살랑 찍혔다냥', '목도리 덕에 올겨울도 따뜻하다냥'],
  beret: ['베레모 하나로 화보 완성이다냥', '베레모 눌러쓰고 파리 감성이다냥'],
  ribbon: ['리본 달고 오늘은 특별한 날이냥', '리본이 먼저 눈에 들어온다냥'],
  glasses: ['동그란 안경 쓰고 지식인 냥발', '안경 너머 눈빛까지 찍혔다냥'],
  bowtie: ['나비넥타이 매고 정장 사진 한 장', '턱시도에 나비넥타이, 완벽한 정장 차림이다냥'],
  bowtieCheck: ['체크 나비넥타이로 소풍 가는 기분이다냥', '체크 무늬까지 또렷하게 찍혔다냥'],
}

const SPECIES_LINES: Record<string, string[]> = {
  vip_crown: ['왕관 VIP냥, 왕관까지 완벽 노출이다냥', 'VIP 손님은 사진도 왕관부터 찍힌다냥'],
  vip_shades: ['선글라스 쓴 채로 쿨하게 찰칵', '인생샷 각도 나왔다냥'],
  persian: ['부스스한 장모까지 고급스럽다냥', '털 한 올 안 뭉개지게 찍혔다냥'],
  norwegian: ['숲에서 온 손님, 장모가 화보 같다냥', '빗질한 보람이 있다냥'],
  siamese: ['샴냥의 파란 눈이 제일 먼저 보인다냥', '얼굴 진한 색이 잘 살았다냥'],
  scottish: ['접힌 귀까지 동글동글 찍혔다냥', '동그란 얼굴에 조명이 딱 맞았다냥'],
  calico: ['세 가지 색이 한 장에 다 들어왔다냥'],
  black: ['까망 털에 노란 눈이 또렷하다냥'],
  tuxedo: ['하얀 셔츠가 오늘도 정갈하다냥'],
  bengal: ['점박이 무늬가 조명에 반짝인다냥'],
}

const ZONE_LINES = [
  ['여권 부스에서 첫 여권사진 찰칵!', '귀·눈썹 완벽 노출이다냥', '배경지 앞에 반듯하게 섰다냥'],
  ['증명실 배경지 앞에서 반듯하게', '증명사진용으로 눈까지 또렷하다냥', '귀·눈썹 완벽 노출이다냥'],
  ['프로필실 조명 아래 인생샷 완성', '소파 옆 조명이 화보를 만들어 준다냥', '이건 여권사진이 아니라 프로필이다냥'],
]

const MOMENT_LINES = {
  fever: ['피버 타임, 오늘 사진관 최고로 바쁘다냥', '피버 타임엔 찰칵찰칵 손이 바쁘다냥'],
  selfie: ['혼자 셀카로 남긴 한 컷', '기다리다 지쳐 셀카로 찍었다냥'],
  event: ['여권사진 퀴즈 맞힌 기념 컷', '오늘의 깜짝 손님, 기념으로 한 장'],
  shooter: ['촬영냥이 알아서 찰칵한 컷', '촬영냥 솜씨로 한 장 더'],
  manual: ['사장님이 직접 고른 한 컷', '마음에 들어서 사진첩에 담아 뒀다냥'],
}

/** 그 순간의 소품·품종·포토존·이벤트를 섞어 한 줄 코멘트를 고른다 */
export function noteFor(p: Pick<PhotoEntry, 'sp' | 'acc' | 'zoneLv' | 'fever' | 'kind' | 'firstMeet' | 'seed'>) {
  const r = rnd(p.seed + 3)
  const zone = ZONE_LINES[clampInt(p.zoneLv, 0, ZONE_LINES.length - 1)]
  const acc = p.acc ? ACC_LINES[p.acc] : undefined
  const sp = SPECIES_LINES[p.sp]

  // 소품을 쓰고 있으면 소품 이야기가 먼저 (사진의 주인공이 소품이니까)
  if (acc && r < 0.8) return acc[Math.floor(rnd(p.seed + 11) * acc.length)]
  if (p.fever && r < 0.9) {
    const l = MOMENT_LINES.fever
    return l[Math.floor(rnd(p.seed + 5) * l.length)]
  }
  if (p.kind === 'selfie' && r < 0.94) return MOMENT_LINES.selfie[Math.floor(rnd(p.seed + 13) * 2)]
  if (p.kind === 'event' && r < 0.9) return MOMENT_LINES.event[Math.floor(rnd(p.seed + 7) * 2)]
  if (p.kind === 'manual') return MOMENT_LINES.manual[Math.floor(rnd(p.seed + 17) * 2)]
  if (sp && r < 0.62) return sp[Math.floor(rnd(p.seed + 2) * sp.length)]
  return zone[Math.floor(rnd(p.seed + 9) * zone.length)]
}

/* ------------------------------------------------------------------- store */

interface GallerySave {
  v: number
  photos: PhotoEntry[]
  total: number
}

const isSpecialShot = (i: ShotInput) =>
  !!(
    i.acc ||
    i.fever ||
    i.firstMeet ||
    i.kind === 'event' ||
    i.sp === 'vip_crown' ||
    i.sp === 'vip_shades'
  )

function saneEntry(raw: unknown, index: number): PhotoEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const e = raw as Partial<PhotoEntry>
  const at = Number(e.at)
  const sp = typeof e.sp === 'string' ? e.sp : 'cheese'
  const seed = Number.isFinite(Number(e.seed)) ? Number(e.seed) : index + 1
  const entry: PhotoEntry = {
    id: typeof e.id === 'string' && e.id ? e.id : `ph-${index}-${Math.floor(seed * 9973)}`,
    at: Number.isFinite(at) && at > 0 ? at : Date.now(),
    sp,
    acc: typeof e.acc === 'string' && e.acc ? e.acc : null,
    zoneLv: clampInt(Number(e.zoneLv), 0, 2),
    lightLv: clampInt(Number(e.lightLv), 0, 2),
    decorLv: clampInt(Number(e.decorLv), 0, 2),
    branchLv: clampInt(Number(e.branchLv), 0, BRANCHES.length - 1),
    backdrop: !!e.backdrop,
    fever: !!e.fever,
    firstMeet: !!e.firstMeet,
    kind: (['shutter', 'selfie', 'shooter', 'event', 'manual'] as ShotKind[]).includes(e.kind as ShotKind)
      ? (e.kind as ShotKind)
      : 'shutter',
    tilt: Number.isFinite(Number(e.tilt)) ? Number(e.tilt) : Math.round((rnd(seed) * 2.4 - 1.2) * 10) / 10,
    facing: e.facing === -1 ? -1 : 1,
    locked: !!e.locked,
    special: !!e.special,
    seed,
    note: typeof e.note === 'string' && e.note ? e.note : '',
  }
  if (!entry.note) entry.note = noteFor(entry)
  return entry
}

function makeEntry(i: ShotInput, at: number, special: boolean, seed: number): PhotoEntry {
  const entry: PhotoEntry = {
    id: `ph-${at.toString(36)}-${seed.toString(36)}`,
    at,
    sp: i.sp,
    acc: i.acc ?? null,
    zoneLv: clampInt(Number(i.zoneLv), 0, 2),
    lightLv: clampInt(Number(i.lightLv), 0, 2),
    decorLv: clampInt(Number(i.decorLv), 0, 2),
    branchLv: clampInt(Number(i.branchLv), 0, BRANCHES.length - 1),
    backdrop: !!i.backdrop,
    fever: !!i.fever,
    firstMeet: !!i.firstMeet,
    kind: i.kind ?? 'shutter',
    tilt: Math.round((rnd(seed) * 2.4 - 1.2) * 10) / 10,
    facing: rnd(seed + 61) > 0.5 ? 1 : -1,
    locked: false,
    special,
    seed,
    note: '',
  }
  entry.note = noteFor(entry)
  return entry
}

class GalleryStore {
  /** 최신 컷이 앞(index 0) */
  photos: PhotoEntry[] = []
  /** 방금 찍힌 컷 — 사진첩의 '지금 컷 담기'가 이걸 저장한다 */
  lastShot: ShotInput | null = null
  total = 0
  private lastOrdinaryAt = 0
  private seedSeq = 1

  constructor() {
    this.hydrate()
  }

  private hydrate() {
    try {
      if (typeof localStorage === 'undefined') return
      const raw = localStorage.getItem(GALLERY_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<GallerySave>
      const list = Array.isArray(parsed.photos) ? parsed.photos : []
      this.photos = list
        .map((p, i) => saneEntry(p, i))
        .filter((p): p is PhotoEntry => !!p)
        .slice(0, MAX_PHOTOS)
      this.total = Math.max(this.photos.length, clampInt(Number(parsed.total), 0, 1e9))
      const newest = this.photos[0]
      if (newest) {
        this.lastShot = {
          sp: newest.sp,
          acc: newest.acc,
          zoneLv: newest.zoneLv,
          lightLv: newest.lightLv,
          decorLv: newest.decorLv,
          branchLv: newest.branchLv,
          backdrop: newest.backdrop,
          fever: newest.fever,
          kind: newest.kind,
          at: newest.at,
        }
      }
    } catch {
      this.photos = []
    }
  }

  private persist() {
    try {
      if (typeof localStorage === 'undefined') return
      const save: GallerySave = { v: 1, photos: this.photos, total: this.total }
      localStorage.setItem(GALLERY_KEY, JSON.stringify(save))
    } catch {
      /* 저장소가 막혀 있어도 이번 플레이 동안은 메모리에 남는다 */
    }
  }

  get count() {
    return this.photos.length
  }

  get full() {
    return this.photos.length >= MAX_PHOTOS
  }

  get allLocked() {
    return this.photos.length > 0 && this.photos.every((p) => p.locked)
  }

  get lockedCount() {
    return this.photos.filter((p) => p.locked).length
  }

  get(id: string | null) {
    if (!id) return null
    return this.photos.find((p) => p.id === id) ?? null
  }

  /**
   * 사진 한 장을 담는다. 특별한 컷(새 손님·소품·피버·VIP·이벤트)이 아니면
   * ORDINARY_GAP_MS 안에 한 번만 저장해 16칸이 금세 돌아가지 않게 한다.
   * 꽉 찼으면 잠그지 않은 가장 오래된 컷을 밀어내고, 전부 잠겨 있으면 담지 않는다(null).
   */
  capture(input: ShotInput, opts: { force?: boolean } = {}): PhotoEntry | null {
    const at = input.at ?? Date.now()
    const special = isSpecialShot(input)
    this.lastShot = { ...input, at }
    if (!special && !opts.force && at - this.lastOrdinaryAt < ORDINARY_GAP_MS) return null
    this.lastOrdinaryAt = at

    if (this.full) {
      let idx = -1
      for (let i = this.photos.length - 1; i >= 0; i--) {
        if (!this.photos[i].locked) {
          idx = i
          break
        }
      }
      if (idx < 0) return null
      this.photos.splice(idx, 1)
    }

    const entry = makeEntry(input, at, special, (Math.floor(at / 1000) + this.seedSeq++ * 7919) | 0)
    // 바로 앞 컷과 코멘트가 똑같으면 한 번 더 뽑는다 — 앨범에서 같은 말이 겹쳐 보이지 않게
    for (let i = 0; i < 3 && this.photos[0] && entry.note === this.photos[0].note; i++) {
      entry.seed = (entry.seed + 104729) | 0
      entry.note = noteFor(entry)
    }
    this.photos.unshift(entry)
    this.total += 1
    this.persist()
    return entry
  }

  /** '지금 컷 담기' — 방금 찍힌 컷을 사진첩에 남긴다. 이미 담긴 컷이면 그 컷을 돌려준다. */
  saveLast(): PhotoEntry | null {
    const l = this.lastShot
    if (!l) return null
    const newest = this.photos[0]
    if (newest && newest.sp === l.sp && (!l.at || newest.at === l.at)) return newest
    return this.capture({ ...l, kind: 'manual' }, { force: true })
  }

  toggleLock(id: string) {
    const p = this.get(id)
    if (!p) return false
    p.locked = !p.locked
    this.persist()
    return p.locked
  }

  remove(id: string) {
    const i = this.photos.findIndex((p) => p.id === id)
    if (i < 0) return false
    this.photos.splice(i, 1)
    this.persist()
    return true
  }

  /** 사진관 초기화와 함께 부른다 */
  clear() {
    this.photos = []
    this.lastShot = null
    this.total = 0
    this.lastOrdinaryAt = 0
    this.persist()
  }
}

export const gallery = new GalleryStore()

/* ---------------------------------------------------------------- 소품 그리기 */

/**
 * 사진 속 소품 — drawCat()의 로컬 좌표(몸 scale 적용 상태)에서 머리 위치를 받아 그린다.
 * costumes 팩이 있는 트리에서는 setAccessoryPainter(drawCatAccessory)로 바꿔 끼우면
 * 게임 화면과 완전히 같은 소품이 사진에 찍힌다.
 */
export type AccessoryPainter = (
  ctx: CanvasRenderingContext2D,
  id: string,
  headY: number,
  opts: { t: number; headR: number },
) => void

let accessoryPainter: AccessoryPainter | null = null

export function setAccessoryPainter(fn: AccessoryPainter | null) {
  accessoryPainter = fn
}

export function drawPhotoAccessory(
  ctx: CanvasRenderingContext2D,
  id: string | null | undefined,
  headY: number,
  t = 0,
) {
  if (!id) return
  const headR = 12.6
  if (accessoryPainter) {
    accessoryPainter(ctx, id, headY, { t, headR })
    return
  }
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  switch (id) {
    case 'santaHat':
      photoSantaHat(ctx, headY, t)
      break
    case 'scarf':
      photoScarf(ctx, headY, headR, t)
      break
    case 'beret':
      photoBeret(ctx, headY)
      break
    case 'ribbon':
      photoRibbon(ctx, headY, t)
      break
    case 'glasses':
      photoGlasses(ctx, headY)
      break
    case 'bowtie':
      photoBow(ctx, headY, headR, false)
      break
    case 'bowtieCheck':
      photoBow(ctx, headY, headR, true)
      break
    default:
      break
  }
  ctx.restore()
}

function photoSantaHat(ctx: CanvasRenderingContext2D, headY: number, t: number) {
  const base = headY - 6.6
  const wob = Math.sin(t * 1.9) * 0.45
  const g = ctx.createLinearGradient(-8, base, 10, headY - 24)
  g.addColorStop(0, '#C9483F')
  g.addColorStop(0.55, '#D8574C')
  g.addColorStop(1, '#B93D36')
  ctx.beginPath()
  ctx.moveTo(-8.8, base + 0.4)
  ctx.bezierCurveTo(-8.2, headY - 16, -3.4, headY - 24.5, 2.6 + wob * 0.6, headY - 26.2)
  ctx.bezierCurveTo(6.6, headY - 27.2, 9.4, headY - 25.2, 9.0 + wob, headY - 22.2)
  ctx.bezierCurveTo(8.4, headY - 24.6, 6.8, headY - 25.2, 4.6, headY - 24.2)
  ctx.bezierCurveTo(0.2, headY - 22.0, 0.0, headY - 12.0, 8.8, base + 0.4)
  ctx.closePath()
  ctx.fillStyle = g
  ctx.fill()
  // 흰 털 밴드
  ctx.fillStyle = '#FFFBF2'
  ctx.beginPath()
  ctx.moveTo(-10.1, base - 1.8)
  ctx.quadraticCurveTo(0, base - 3.6, 10.1, base - 1.8)
  ctx.lineTo(10.1, base + 2.4)
  ctx.quadraticCurveTo(8.2, base + 4.6, 6.6, base + 2.9)
  ctx.quadraticCurveTo(4.8, base + 4.8, 3.0, base + 2.9)
  ctx.quadraticCurveTo(1.2, base + 4.8, -0.6, base + 2.9)
  ctx.quadraticCurveTo(-2.4, base + 4.8, -4.2, base + 2.9)
  ctx.quadraticCurveTo(-6.0, base + 4.8, -7.8, base + 2.9)
  ctx.quadraticCurveTo(-9.2, base + 4.4, -10.1, base + 2.2)
  ctx.closePath()
  ctx.fill()
  // 폼폼
  const px = 8.6 + wob * 1.4
  const py = headY - 23.4
  ctx.fillStyle = '#FFFBF2'
  ell(ctx, px, py, 3.4, 3.2)
  ctx.fill()
  ctx.fillStyle = 'rgba(226, 214, 198, 0.45)'
  ell(ctx, px + 0.8, py + 1.0, 2.0, 1.5)
  ctx.fill()
}

function photoScarf(ctx: CanvasRenderingContext2D, headY: number, headR: number, t: number) {
  const y = headY + headR * 0.94 + 0.6
  const sway = Math.sin(t * 2.1) * 0.35
  // 목에 감긴 두 겹
  const g = ctx.createLinearGradient(0, y - 3.4, 0, y + 3.4)
  g.addColorStop(0, '#F0AC9C')
  g.addColorStop(0.45, '#E49181')
  g.addColorStop(1, '#C97365')
  ctx.fillStyle = g
  rr(ctx, -9.8, y - 3.2, 19.6, 6.2, 3.1)
  ctx.fill()
  ctx.fillStyle = 'rgba(206, 120, 105, 0.5)'
  ctx.beginPath()
  ctx.moveTo(-8.4, y + 0.6)
  ctx.quadraticCurveTo(0, y + 3.6, 9.2, y + 0.6)
  ctx.quadraticCurveTo(9.4, y + 3.4, 8.6, y + 3.6)
  ctx.quadraticCurveTo(0, y + 6.2, -8.0, y + 3.6)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(168, 92, 80, 0.35)'
  ctx.lineWidth = 0.55
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath()
    ctx.moveTo(i * 2.05, y - 2.6)
    ctx.lineTo(i * 2.15, y + 2.4)
    ctx.stroke()
  }
  // 늘어뜨린 끝
  ctx.save()
  ctx.translate(5.0, y + 1.8)
  ctx.rotate(0.13 + sway * 0.02)
  const tg = ctx.createLinearGradient(0, 0, 5, 14)
  tg.addColorStop(0, '#E69789')
  tg.addColorStop(0.6, '#DE8A7B')
  tg.addColorStop(1, '#C66F60')
  ctx.fillStyle = tg
  ctx.beginPath()
  ctx.moveTo(-3.0, -0.4)
  ctx.quadraticCurveTo(3.4, -0.9, 3.2, 2.2)
  ctx.lineTo(3.0, 13.4)
  ctx.quadraticCurveTo(0.2, 15.2, -2.8, 13.2)
  ctx.lineTo(-3.0, 2.2)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 249, 240, 0.5)'
  ctx.fillRect(-2.9, 3.4, 5.9, 1.1)
  ctx.fillRect(-2.9, 8.6, 5.9, 1.1)
  ctx.strokeStyle = '#C97365'
  ctx.lineWidth = 0.7
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath()
    ctx.moveTo(i * 1.7, 13.6)
    ctx.lineTo(i * 1.9, 15.8)
    ctx.stroke()
  }
  ctx.restore()
}

function photoBeret(ctx: CanvasRenderingContext2D, headY: number) {
  ctx.save()
  ctx.translate(0.4, headY - 12.0)
  ctx.rotate(-0.19)
  ctx.fillStyle = 'rgba(96, 68, 48, 0.13)'
  ell(ctx, 0.4, 5.6, 10.4, 2.8)
  ctx.fill()
  const g = ctx.createLinearGradient(-8, -6, 7, 6)
  g.addColorStop(0, '#C77E90')
  g.addColorStop(0.6, '#AF6679')
  g.addColorStop(1, '#965366')
  ctx.fillStyle = g
  ell(ctx, 0, 0, 10.4, 6.9, -0.05)
  ctx.fill()
  ctx.fillStyle = '#8E4E60'
  ell(ctx, 0, 4.0, 8.6, 2.6, -0.04)
  ctx.fill()
  ctx.fillStyle = '#B56D7F'
  ell(ctx, 0, 3.2, 9.4, 2.2, -0.04)
  ctx.fill()
  ctx.strokeStyle = '#8E4E60'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(0.4, -6.3)
  ctx.lineTo(0.9, -8.1)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 240, 244, 0.32)'
  ell(ctx, -3.4, -2.4, 4.4, 2.0, -0.34)
  ctx.fill()
  ctx.restore()
}

function photoRibbon(ctx: CanvasRenderingContext2D, headY: number, t: number) {
  const sway = Math.sin(t * 2.4) * 0.06
  ctx.save()
  ctx.translate(10.0, headY - 4.8)
  ctx.rotate(0.3 + sway)
  ctx.fillStyle = '#EB9BB0'
  ctx.beginPath()
  ctx.moveTo(-0.4, 0.6)
  ctx.quadraticCurveTo(-3.4, 3.2, -4.6, 6.4)
  ctx.lineTo(-2.4, 6.9)
  ctx.quadraticCurveTo(-1.2, 3.4, 0.9, 1.6)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0.6, 0.8)
  ctx.quadraticCurveTo(1.4, 3.6, 0.4, 6.6)
  ctx.lineTo(2.4, 6.6)
  ctx.quadraticCurveTo(3.0, 3.4, 2.0, 1.4)
  ctx.closePath()
  ctx.fill()
  const g = ctx.createLinearGradient(-6, -4, 6, 4)
  g.addColorStop(0, '#FBD3DF')
  g.addColorStop(0.55, '#F6B2C4')
  g.addColorStop(1, '#E793AB')
  for (const dir of [-1, 1] as const) {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(dir * 2.4, -4.4, dir * 6.6, -3.9, dir * 6.2, 0.2)
    ctx.bezierCurveTo(dir * 6.0, 3.6, dir * 2.6, 3.4, 0, 0)
    ctx.closePath()
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = 'rgba(190, 110, 132, 0.35)'
    ctx.lineWidth = 0.6
    ctx.stroke()
  }
  ctx.fillStyle = '#F7C2D1'
  ell(ctx, 0, 0, 1.5, 1.5)
  ctx.fill()
  ctx.restore()
}

function photoGlasses(ctx: CanvasRenderingContext2D, headY: number) {
  const eyeY = headY + 0.4
  const ex = 5.1
  const r = 4.25
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'
  for (const sx of [-1, 1] as const) {
    ell(ctx, sx * ex, eyeY, r, r)
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(88, 70, 58, 0.92)'
  ctx.lineWidth = 0.95
  for (const sx of [-1, 1] as const) {
    ell(ctx, sx * ex, eyeY, r, r)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(226, 186, 108, 0.8)'
  ctx.lineWidth = 0.45
  for (const sx of [-1, 1] as const) {
    ell(ctx, sx * ex, eyeY, r - 0.6, r - 0.6)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(88, 70, 58, 0.9)'
  ctx.lineWidth = 0.85
  ctx.beginPath()
  ctx.moveTo(-0.9, eyeY - 0.5)
  ctx.quadraticCurveTo(0, eyeY + 0.9, 0.9, eyeY - 0.5)
  ctx.stroke()
  for (const sx of [-1, 1] as const) {
    ctx.beginPath()
    ctx.moveTo(sx * (ex + r - 0.2), eyeY - 0.9)
    ctx.quadraticCurveTo(sx * (ex + r + 2.0), eyeY - 2.2, sx * 11.6, eyeY - 3.6)
    ctx.stroke()
  }
}

function photoBow(ctx: CanvasRenderingContext2D, headY: number, headR: number, check: boolean) {
  const y = headY + headR * 0.94 + 0.8
  const wing = (dir: 1 | -1) => {
    ctx.beginPath()
    ctx.moveTo(dir * 1.0, y - 1.5)
    ctx.bezierCurveTo(dir * 3.8, y - 3.4, dir * 7.1, y - 3.1, dir * 6.9, y)
    ctx.bezierCurveTo(dir * 7.1, y + 3.1, dir * 3.8, y + 3.4, dir * 1.0, y + 1.5)
    ctx.closePath()
  }
  for (const dir of [-1, 1] as const) {
    wing(dir)
    if (check) {
      ctx.fillStyle = '#FFF8EC'
      ctx.fill()
      ctx.save()
      wing(dir)
      ctx.clip()
      ctx.globalAlpha = 0.8
      ctx.strokeStyle = '#8FB6D4'
      ctx.lineWidth = 2.0
      for (let gx = -8; gx <= 8; gx += 2.4) {
        ctx.beginPath()
        ctx.moveTo(gx, y - 5)
        ctx.lineTo(gx, y + 5)
        ctx.stroke()
      }
      ctx.strokeStyle = '#DE93A4'
      ctx.lineWidth = 1.8
      for (let gy = -5; gy <= 5; gy += 2.4) {
        ctx.beginPath()
        ctx.moveTo(-9, y + gy)
        ctx.lineTo(9, y + gy)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      ctx.restore()
      wing(dir)
      ctx.strokeStyle = 'rgba(150, 112, 80, 0.35)'
      ctx.lineWidth = 0.7
      ctx.stroke()
    } else {
      const g = ctx.createLinearGradient(0, y - 4, 0, y + 4)
      g.addColorStop(0, '#E58A9A')
      g.addColorStop(1, '#C96276')
      ctx.fillStyle = g
      ctx.fill()
      ctx.strokeStyle = 'rgba(140, 70, 88, 0.45)'
      ctx.lineWidth = 0.7
      ctx.stroke()
    }
  }
  ctx.fillStyle = check ? '#F3E4CE' : '#D9758A'
  rr(ctx, -1.5, y - 1.8, 3, 3.6, 1.3)
  ctx.fill()
  ctx.strokeStyle = check ? 'rgba(150, 112, 80, 0.4)' : 'rgba(140, 70, 88, 0.5)'
  ctx.lineWidth = 0.6
  ctx.stroke()
}

/* ------------------------------------------------------------- 폴라로이드 그리기 */

export interface PolaroidOpts {
  /** 카드 그림자 (온라인 갤러리처럼 카드가 떠 보여야 할 때) */
  shadow?: boolean
  /** 애니메이션 시간(초) — 소품이 살랑이는 정도 */
  t?: number
}

/**
 * 폴라로이드 한 장을 (0,0)-(w,h)에 그린다. ctx에는 DPR 변환이 이미 걸려 있어도 되고,
 * 없으면 renderPolaroid()가 카드 폭에 맞춰 스스로 배율을 건다.
 */
export function renderPolaroid(
  ctx: CanvasRenderingContext2D,
  p: PhotoEntry,
  w = POLAROID_W,
  h = (w * POLAROID_H) / POLAROID_W,
  o: PolaroidOpts = {},
) {
  const k = w / POLAROID_W
  ctx.save()
  ctx.scale(k, h / POLAROID_H)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  if (o.shadow) {
    ctx.save()
    ctx.fillStyle = 'rgba(120, 88, 58, 0.18)'
    rr(ctx, 4, 7, 292, 362, 8)
    ctx.fill()
    ctx.restore()
  }

  // 종이
  const paper = ctx.createLinearGradient(0, 0, 0, POLAROID_H)
  paper.addColorStop(0, '#FFFEFA')
  paper.addColorStop(0.72, '#FFFCF4')
  paper.addColorStop(1, '#FBF5E9')
  ctx.fillStyle = paper
  rr(ctx, 0, 0, POLAROID_W, POLAROID_H, 6)
  ctx.fill()
  ctx.strokeStyle = 'rgba(160, 130, 100, 0.2)'
  ctx.lineWidth = 1
  ctx.stroke()

  // 사진 창
  ctx.save()
  rr(ctx, 16, 16, 268, 268, 3)
  ctx.clip()
  ctx.translate(16, 16)
  drawPhotoScene(ctx, p, o.t ?? 0.9)
  ctx.restore()

  // 사진 창 안쪽 헤어라인
  ctx.strokeStyle = 'rgba(107, 79, 58, 0.16)'
  ctx.lineWidth = 0.9
  rr(ctx, 16, 16, 268, 268, 3)
  ctx.stroke()

  // 기념할 만한 컷 배지
  if (isStarShot(p)) {
    ctx.save()
    ctx.translate(252, 34)
    ctx.fillStyle = 'rgba(255, 253, 246, 0.92)'
    ell(ctx, 0, 0, 12.5, 12.5)
    ctx.fill()
    ctx.strokeStyle = 'rgba(226, 186, 108, 0.9)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = '#E3B25C'
    starPath(ctx, 0, 0.4, 7.2)
    ctx.fill()
    ctx.restore()
  }

  drawCaption(ctx, p)
  ctx.restore()
}

/** 썸네일 canvas에 바로 그린다 (React 컴포넌트용) */
export function paintPolaroid(canvas: HTMLCanvasElement | null, p: PhotoEntry, cssWidth: number) {
  if (!canvas || !cssWidth) return
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1)
  const w = Math.round(cssWidth * dpr)
  const h = Math.round(((cssWidth * POLAROID_H) / POLAROID_W) * dpr)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const scale = w / POLAROID_W
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  renderPolaroid(ctx, p, POLAROID_W, POLAROID_H)
}

function drawCaption(ctx: CanvasRenderingContext2D, p: PhotoEntry) {
  // 촬영 일시 · 지점 · 포토존
  ctx.fillStyle = '#A6927C'
  ctx.font = font(9.4, 700)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const place = `${stamp(p.at)} · ${branchShort(p.branchLv)} · ${zoneName(p.zoneLv)}`
  ctx.fillText(fitText(ctx, place, 250), 24, 303)

  // 손글씨 같은 한 줄 코멘트 (최대 두 줄)
  ctx.fillStyle = '#5B4433'
  ctx.font = font(12.2, 800)
  wrapText(ctx, p.note, 24, 324, 252, 15.6, 2)

  // 발도장
  ctx.save()
  ctx.globalAlpha = 0.42
  ctx.fillStyle = '#E2917F'
  ell(ctx, 254, 350, 4.6, 4.0)
  ctx.fill()
  for (let i = 0; i < 4; i++) {
    const a = -1.05 + i * 0.5
    ell(ctx, 254 + Math.cos(a) * 5.4, 350 + Math.sin(a) * 5.2, 1.5, 1.6)
    ctx.fill()
  }
  ctx.restore()
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text
  let out = text
  while (out.length > 4 && ctx.measureText(out + '…').width > max) out = out.slice(0, -1)
  return out + '…'
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines = 2,
) {
  const chars = Array.from(text.replace(/\s+/g, ' ').trim())
  const lines: string[] = []
  let cur = ''
  for (const ch of chars) {
    if (cur && ctx.measureText(cur + ch).width > maxW) {
      lines.push(cur)
      cur = ch
      if (lines.length >= maxLines) {
        // 넘치는 나머지는 마지막 줄 끝을 말줄임으로 정리한다
        let last = lines[maxLines - 1]
        while (last.length > 2 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1)
        lines[maxLines - 1] = last + '…'
        cur = ''
        break
      }
    } else {
      cur += ch
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur)
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineH))
}

/* --------------------------------------------------------------- 사진 속 스튜디오 */

const SCENE = 268

function backdropColors(p: PhotoEntry): [string, string] {
  if (p.backdrop) return ['#FFE2D0', '#E7D8F4']
  if (p.zoneLv >= 2) return ['#E7DCF6', '#D8C8EE']
  if (p.zoneLv === 1) return ['#D9EFE3', '#C2E3D3']
  return ['#FFE6D2', '#FBD3BC']
}

function drawPhotoScene(ctx: CanvasRenderingContext2D, p: PhotoEntry, t: number) {
  const clothBottom = 180
  const sp = speciesById(p.sp)

  // 벽 · 바닥
  ctx.fillStyle = '#FFF2DE'
  ctx.fillRect(0, 0, SCENE, SCENE)
  const floor = ctx.createLinearGradient(0, clothBottom - 10, 0, SCENE)
  floor.addColorStop(0, '#F9E1BE')
  floor.addColorStop(1, '#EECD9E')
  ctx.fillStyle = floor
  ctx.fillRect(0, clothBottom - 10, SCENE, SCENE - clothBottom + 10)
  ctx.strokeStyle = 'rgba(207, 145, 96, 0.2)'
  ctx.lineWidth = 0.9
  for (let i = 0; i < 3; i++) {
    const y = clothBottom + 20 + i * 26
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.quadraticCurveTo(SCENE / 2, y - 2.4, SCENE, y)
    ctx.stroke()
  }

  // 걸이 봉 + 배경천
  drawRod(ctx)
  drawCloth(ctx, p, clothBottom, t)

  // 벽 장식: 장식 단계가 올라가면 미니 가랜드
  if (p.decorLv >= 2) drawGarland(ctx)

  // 바닥에 드리운 배경천 그림자
  const shade = ctx.createLinearGradient(0, clothBottom - 6, 0, clothBottom + 12)
  shade.addColorStop(0, 'rgba(120, 88, 58, 0.16)')
  shade.addColorStop(1, 'rgba(120, 88, 58, 0)')
  ctx.fillStyle = shade
  ctx.fillRect(0, clothBottom - 6, SCENE, 18)

  // 조명
  if (p.lightLv >= 1) drawRingLight(ctx)
  if (p.lightLv >= 2) drawSoftbox(ctx)

  // 촬영용 스툴
  const seatY = 196
  drawStool(ctx, 134, seatY)

  // 고양이 — drawCat을 그대로 써서 게임 화면과 같은 얼굴·무늬
  const feetY = 194
  const s = p.kind === 'selfie' ? 2.62 : 2.86
  const pose = p.kind === 'selfie' ? 'sit' : 'photo'
  ctx.save()
  ctx.translate(134, feetY)
  drawCat(ctx, {
    sp,
    s,
    t,
    facing: p.facing,
    pose,
    blink: 0,
    happy: p.fever || !!p.acc,
  })
  ctx.save()
  ctx.scale(p.facing * s, s)
  drawPhotoAccessory(ctx, p.acc, -35, t)
  ctx.restore()
  ctx.restore()

  // 플래시 반짝임 · 비네트
  if (p.special) drawSparkles(ctx)
  const vig = ctx.createRadialGradient(134, 128, 60, 134, 134, 190)
  vig.addColorStop(0, 'rgba(255, 250, 236, 0)')
  vig.addColorStop(1, 'rgba(122, 88, 58, 0.16)')
  ctx.fillStyle = vig
  ctx.fillRect(0, 0, SCENE, SCENE)
  // 스튜디오 조명의 따뜻한 광
  const warm = ctx.createRadialGradient(62, 34, 10, 62, 34, 150)
  warm.addColorStop(0, 'rgba(255, 246, 214, 0.5)')
  warm.addColorStop(1, 'rgba(255, 246, 214, 0)')
  ctx.fillStyle = warm
  ctx.fillRect(0, 0, SCENE, SCENE)
  void sp
}

function drawRod(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, 0, 8)
  g.addColorStop(0, '#E2AC78')
  g.addColorStop(1, '#C4885A')
  ctx.fillStyle = g
  rr(ctx, -4, 0, SCENE + 8, 8, 4)
  ctx.fill()
  ctx.fillStyle = '#E8C083'
  ell(ctx, 5, 4, 3.4, 3.4)
  ctx.fill()
  ell(ctx, SCENE - 5, 4, 3.4, 3.4)
  ctx.fill()
}

function drawCloth(ctx: CanvasRenderingContext2D, p: PhotoEntry, bottom: number, t: number) {
  const [c0, c1] = backdropColors(p)
  const top = 6
  const g = ctx.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, c0)
  g.addColorStop(1, c1)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, top)
  ctx.lineTo(SCENE, top)
  ctx.lineTo(SCENE, bottom - 8)
  ctx.quadraticCurveTo(SCENE - 46, bottom + 9, SCENE * 0.55, bottom - 1)
  ctx.quadraticCurveTo(46, bottom - 10, 0, bottom - 5)
  ctx.closePath()
  ctx.fill()

  // 주름
  ctx.save()
  ctx.globalAlpha = 0.13
  for (let i = 0; i < 6; i++) {
    const fx = 12 + i * 44 + Math.sin(t * 0.6 + i) * 1.2
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#8C6A58'
    ctx.beginPath()
    ctx.moveTo(fx, top + 2)
    ctx.lineTo(fx + 12, top + 2)
    ctx.lineTo(fx + 16, bottom - 10)
    ctx.lineTo(fx + 3, bottom - 10)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // 배경지 무늬 — 하트, 시그니처 배경지 팩이면 별
  ctx.save()
  ctx.globalAlpha = 0.42
  ctx.fillStyle = '#FFFFFF'
  for (let i = 0; i < 9; i++) {
    const px = 30 + (i % 4) * 66
    const py = 44 + Math.floor(i / 4) * 58
    if (py > bottom - 26) continue
    if (p.backdrop) starPath(ctx, px, py, 4.8, i * 0.4)
    else heartPath(ctx, px, py, 5.4)
    ctx.fill()
  }
  ctx.restore()

  // 포토존 이름표
  ctx.fillStyle = 'rgba(255, 253, 246, 0.82)'
  rr(ctx, 12, 14, 60, 15, 5)
  ctx.fill()
  ctx.fillStyle = '#B07A50'
  ctx.font = font(8.4, 800)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(zoneName(p.zoneLv), 42, 21.8)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}

function drawGarland(ctx: CanvasRenderingContext2D) {
  const y0 = 36
  ctx.save()
  ctx.strokeStyle = 'rgba(140, 110, 84, 0.45)'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(-2, y0 + 5)
  ctx.quadraticCurveTo(SCENE / 2, y0 + 21, SCENE + 2, y0 + 3)
  ctx.stroke()
  for (let i = 0; i < 9; i++) {
    const px = 8 + i * 31
    const py = y0 + 6 + Math.sin((i / 8) * Math.PI) * 14
    ctx.fillStyle = 'rgba(255, 246, 214, 0.75)'
    ell(ctx, px, py, 5.4, 5.4)
    ctx.fill()
    ctx.fillStyle = i % 3 === 0 ? '#F6C6A0' : i % 3 === 1 ? '#F8D98A' : '#F3B0AE'
    ell(ctx, px, py, 2.3, 2.6)
    ctx.fill()
  }
  ctx.restore()
}

function drawRingLight(ctx: CanvasRenderingContext2D) {
  const cx = 236
  const cy = 88
  ctx.save()
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 54)
  glow.addColorStop(0, 'rgba(255, 244, 214, 0.7)')
  glow.addColorStop(1, 'rgba(255, 244, 214, 0)')
  ctx.fillStyle = glow
  ell(ctx, cx, cy, 54, 54)
  ctx.fill()
  ctx.strokeStyle = 'rgba(139, 129, 120, 0.8)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx, cy + 26)
  ctx.lineTo(cx, 192)
  ctx.stroke()
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(cx - 10, 194)
  ctx.lineTo(cx + 10, 194)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255, 250, 236, 0.95)'
  ctx.lineWidth = 5.6
  ctx.beginPath()
  ctx.arc(cx, cy, 26, 0, TAU)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255, 226, 170, 0.85)'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.arc(cx, cy, 26, 0, TAU)
  ctx.stroke()
  ctx.restore()
}

function drawSoftbox(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(9, 66)
  ctx.rotate(-0.06)
  const g = ctx.createRadialGradient(18, 34, 8, 18, 34, 106)
  g.addColorStop(0, 'rgba(255, 246, 218, 0.66)')
  g.addColorStop(1, 'rgba(255, 246, 218, 0)')
  ctx.fillStyle = g
  ell(ctx, 18, 34, 106, 106)
  ctx.fill()
  // 거치대 (패널 아래로 내려와 바닥에 닿는다)
  ctx.strokeStyle = 'rgba(139, 123, 108, 0.8)'
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(13, 56)
  ctx.lineTo(13, 132)
  ctx.stroke()
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(4, 132)
  ctx.lineTo(22, 132)
  ctx.stroke()
  // 패널 테두리
  ctx.fillStyle = 'rgba(255, 252, 243, 0.88)'
  rr(ctx, -3, 0, 31, 64, 6)
  ctx.fill()
  ctx.strokeStyle = 'rgba(186, 166, 144, 0.38)'
  ctx.lineWidth = 1
  ctx.stroke()
  // 발광면
  const face = ctx.createLinearGradient(0, 0, 0, 64)
  face.addColorStop(0, 'rgba(255, 245, 216, 0.95)')
  face.addColorStop(1, 'rgba(255, 234, 192, 0.5)')
  ctx.fillStyle = face
  rr(ctx, 1, 4, 23, 56, 4)
  ctx.fill()
  ctx.restore()
}

function drawStool(ctx: CanvasRenderingContext2D, cx: number, seatY: number) {
  ctx.save()
  ctx.fillStyle = 'rgba(120, 88, 58, 0.16)'
  ell(ctx, cx, seatY + 30, 46, 9)
  ctx.fill()
  ctx.strokeStyle = '#CF9160'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(cx - 30, seatY + 4)
  ctx.lineTo(cx - 41, seatY + 33)
  ctx.moveTo(cx + 30, seatY + 4)
  ctx.lineTo(cx + 41, seatY + 33)
  ctx.stroke()
  ctx.lineWidth = 2.8
  ctx.beginPath()
  ctx.moveTo(cx - 12, seatY + 6)
  ctx.lineTo(cx - 17, seatY + 23)
  ctx.moveTo(cx + 12, seatY + 6)
  ctx.lineTo(cx + 17, seatY + 23)
  ctx.stroke()
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.moveTo(cx - 38, seatY + 23)
  ctx.lineTo(cx + 38, seatY + 23)
  ctx.stroke()
  ctx.fillStyle = '#E9B181'
  ell(ctx, cx, seatY, 42, 10)
  ctx.fill()
  ctx.fillStyle = '#F7D3AD'
  ell(ctx, cx, seatY - 2, 38, 7.4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(207, 145, 96, 0.55)'
  ctx.lineWidth = 1.1
  ell(ctx, cx, seatY, 42, 10)
  ctx.stroke()
  ctx.restore()
}

function drawSparkles(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.fillStyle = '#FFF6D8'
  ctx.globalAlpha = 0.92
  starPath(ctx, 198, 50, 9, 0.25, 0.28)
  ctx.fill()
  ctx.globalAlpha = 0.62
  starPath(ctx, 216, 32, 5.6, 0.8, 0.3)
  ctx.fill()
  ctx.restore()
}
