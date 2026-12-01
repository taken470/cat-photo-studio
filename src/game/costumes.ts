/**
 * costumes.ts — 고양이 손님 소품·코스튬과 스튜디오 12월 겨울 장식 (순수 Canvas 2D 벡터)
 *
 * · 외부 이미지 파일 0개 / 유료 API 0개: 모든 그림은 경로·타원·그라디언트로만 그린다.
 * · 좌표계: drawCats.ts의 drawCat()이 ctx.scale(facing*s, s)를 적용한 "고양이 로컬 공간".
 *   고양이 발끝이 (0,0)이고 위쪽이 음수 y이며, 머리 중심은 baseY - 33(headY)에 있다.
 *   drawCat()이 headY/baseY를 계산해 그대로 넘겨 주므로 소품이 머리·턱·목 위치에 정확히 붙는다.
 * · 스튜디오 장식: 벽면(0~254)의 파스텔 톤을 해치지 않도록 채도를 낮춘 색만 쓴다.
 */

export type AccessoryId =
  | 'bowtie'
  | 'bowtieCheck'
  | 'ribbon'
  | 'glasses'
  | 'beret'
  | 'santaHat'
  | 'scarf'

export type AccessoryKind = 'classic' | 'winter'

export interface AccessoryDef {
  id: AccessoryId
  /** 도감·UI에 쓸 이름 */
  label: string
  kind: AccessoryKind
  /** 같은 그룹 안에서 뽑힐 가중치 */
  weight: number
}

/** 6종(나비넥타이 클래식·체크 2가지) + 12월 겨울 소품 2종 = 7가지. */
export const ACCESSORIES: AccessoryDef[] = [
  { id: 'bowtie', label: '나비넥타이', kind: 'classic', weight: 22 },
  { id: 'bowtieCheck', label: '체크 나비넥타이', kind: 'classic', weight: 16 },
  { id: 'ribbon', label: '파스텔 리본', kind: 'classic', weight: 20 },
  { id: 'glasses', label: '동그란 안경', kind: 'classic', weight: 18 },
  { id: 'beret', label: '베레모', kind: 'classic', weight: 16 },
  { id: 'santaHat', label: '12월 산타모자', kind: 'winter', weight: 30 },
  { id: 'scarf', label: '12월 목도리', kind: 'winter', weight: 30 },
]

export const ACCESSORY_BY_ID: Record<AccessoryId, AccessoryDef> = ACCESSORIES.reduce(
  (m, a) => {
    m[a.id] = a
    return m
  },
  {} as Record<AccessoryId, AccessoryDef>,
)

export const WINTER_ACCESSORY_IDS: AccessoryId[] = ACCESSORIES.filter((a) => a.kind === 'winter').map((a) => a.id)
export const CLASSIC_ACCESSORY_IDS: AccessoryId[] = ACCESSORIES.filter((a) => a.kind === 'classic').map((a) => a.id)

/** 손님이 소품을 착용하고 등장할 기본 확률 */
export const WEAR_CHANCE = 0.4
/** 겨울 시즌에 겨울 소품이 뽑힐 비중(나머지는 평소 소품) */
export const WINTER_SHARE = 0.68

export function isWinterAccessory(id: AccessoryId): boolean {
  return ACCESSORY_BY_ID[id].kind === 'winter'
}

export function accessoryLabel(id: AccessoryId): string {
  return ACCESSORY_BY_ID[id].label
}

/** 12월~2월을 겨울 시즌으로 본다. (한국 기준 달력) */
export function winterNow(d: Date = new Date()): boolean {
  const m = d.getMonth()
  return m === 11 || m === 0 || m === 1
}

function weightedPick(ids: AccessoryId[], rng: () => number): AccessoryId {
  const total = ids.reduce((a, id) => a + ACCESSORY_BY_ID[id].weight, 0)
  let r = rng() * total
  for (const id of ids) {
    r -= ACCESSORY_BY_ID[id].weight
    if (r <= 0) return id
  }
  return ids[ids.length - 1]
}

export interface AccessoryPickOpts {
  /** 착용 확률(0~1). 기본 WEAR_CHANCE(0.4) */
  chance?: number
  /** 겨울 시즌 여부. 기본 winterNow() — 12월에는 산타모자·목도리가 우선 나온다 */
  winter?: boolean
  /** 테스트·재현용 난수(0~1). 기본 Math.random */
  rng?: () => number
  /** 겨울일 때 겨울 소품을 고를 비중. 기본 WINTER_SHARE */
  winterShare?: number
}

/**
 * 손님 스폰 시 불러 쓰는 헬퍼. 벗고 나오거나(null), 7가지 중 하나를 돌려준다.
 * 12월에는 40% 착용 중 약 2/3가 산타모자·목도리라 겨울 손님이 눈에 띄게 늘어난다.
 */
export function pickAccessoryForCat(o: AccessoryPickOpts = {}): AccessoryId | null {
  const rng = o.rng ?? Math.random
  const chance = o.chance ?? WEAR_CHANCE
  if (rng() >= chance) return null
  const winter = o.winter ?? winterNow()
  const winterShare = winter ? o.winterShare ?? WINTER_SHARE : 0
  const pool = winterShare > 0 && rng() < winterShare ? WINTER_ACCESSORY_IDS : CLASSIC_ACCESSORY_IDS
  return weightedPick(pool, rng)
}

/* ------------------------------------------------------------------ helpers */

const TAU = Math.PI * 2

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU)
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

/** 잎 하나 — 밑동(tx,ty)에서 끝(tipx,tipy)으로 부푼 타원형 */
function leaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  rot: number,
  fill: string,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(wid, -len * 0.25, wid * 0.62, -len * 0.82, 0, -len)
  ctx.bezierCurveTo(-wid * 0.62, -len * 0.82, -wid, -len * 0.25, 0, 0)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  ctx.restore()
}

/* ------------------------------------------------------------ cat accessory */

export interface CatAccessoryOpts {
  id: AccessoryId
  /** drawCat()이 계산한 머리 중심 y (발끝 기준) */
  headY: number
  /** 머리 반지름. 기본 12.6 (drawCats와 동일) */
  headR?: number
  pose?: 'walk' | 'stand' | 'sit' | 'photo'
  /** 목도리 술·리본이 살랑이는 애니메이션 시간 */
  t?: number
}

/**
 * 고양이 로컬 공간(ctx.scale(facing*s, s) 적용 상태)에서 소품을 그린다.
 * drawCat({ accessory })가 내부에서 호출하므로 게임에서는 좌표를 직접 다룰 일이 없다.
 */
export function drawCatAccessory(ctx: CanvasRenderingContext2D, o: CatAccessoryOpts) {
  const headY = o.headY
  const headR = o.headR ?? 12.6
  const t = o.t ?? 0
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  switch (o.id) {
    case 'bowtie':
      drawBowTie(ctx, headY, headR, false)
      break
    case 'bowtieCheck':
      drawBowTie(ctx, headY, headR, true)
      break
    case 'ribbon':
      drawRibbon(ctx, headY, t)
      break
    case 'glasses':
      drawGlasses(ctx, headY)
      break
    case 'beret':
      drawBeret(ctx, headY)
      break
    case 'santaHat':
      drawSantaHat(ctx, headY, t)
      break
    case 'scarf':
      drawScarf(ctx, headY, headR, t)
      break
    default:
      break
  }
  ctx.restore()
}

/** 턱 바로 아래(목) — 나비넥타이 중심 */
function neckY(headY: number, headR: number) {
  return headY + headR * 0.94 + 1.4
}

function drawBowTie(ctx: CanvasRenderingContext2D, headY: number, headR: number, check: boolean) {
  const y = neckY(headY, headR) - 0.6
  const wing = (dir: 1 | -1) => {
    ctx.beginPath()
    ctx.moveTo(dir * 1.0, y - 1.5)
    ctx.bezierCurveTo(dir * 3.8, y - 3.4, dir * 7.1, y - 3.1, dir * 6.9, y)
    ctx.bezierCurveTo(dir * 7.1, y + 3.1, dir * 3.8, y + 3.4, dir * 1.0, y + 1.5)
    ctx.closePath()
  }
  ctx.save()
  // neck strap behind the bow
  ctx.strokeStyle = check ? 'rgba(150, 112, 80, 0.35)' : 'rgba(140, 70, 88, 0.35)'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.moveTo(-7.4, y - 1.6)
  ctx.quadraticCurveTo(0, y - 4.2, 7.4, y - 1.6)
  ctx.stroke()
  // soft shadow under the knot
  ctx.fillStyle = 'rgba(96, 68, 48, 0.13)'
  ell(ctx, 0, y + 2.4, 6.8, 2.2)
  ctx.fill()

  for (const dir of [-1, 1] as const) {
    wing(dir)
    if (check) {
      // 깅엄 체크: 아이보리 바탕 + 또렷한 세로·가로 줄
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
      // 접힌 천 하이라이트
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(dir * 2.6, y - 1.4)
      ctx.quadraticCurveTo(dir * 4.6, y - 2.6, dir * 6.2, y - 1.9)
      ctx.stroke()
    }
  }
  // knot
  ctx.fillStyle = check ? '#F3E4CE' : '#D9758A'
  rr(ctx, -1.5, y - 1.8, 3, 3.6, 1.3)
  ctx.fill()
  ctx.strokeStyle = check ? 'rgba(150, 112, 80, 0.4)' : 'rgba(140, 70, 88, 0.5)'
  ctx.lineWidth = 0.6
  ctx.stroke()
  ctx.restore()
}

function drawRibbon(ctx: CanvasRenderingContext2D, headY: number, t: number) {
  const sway = Math.sin(t * 2.4) * 0.06
  ctx.save()
  ctx.translate(10.1, headY - 4.6)
  ctx.rotate(0.30 + sway)
  // tails first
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
  // loops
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
  ctx.strokeStyle = 'rgba(190, 110, 132, 0.4)'
  ctx.lineWidth = 0.5
  ctx.stroke()
  ctx.restore()
}

function drawGlasses(ctx: CanvasRenderingContext2D, headY: number) {
  const eyeY = headY + 0.4
  const ex = 5.1
  const r = 4.25
  ctx.save()
  // lenses
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'
  for (const sx of [-1, 1] as const) {
    ell(ctx, sx * ex, eyeY, r, r)
    ctx.fill()
  }
  // frames: dark rim + thin gold inner line so it reads as both 금테/검은테
  ctx.strokeStyle = 'rgba(88, 70, 58, 0.92)'
  ctx.lineWidth = 0.95
  for (const sx of [-1, 1] as const) {
    ell(ctx, sx * ex, eyeY, r, r)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(226, 186, 108, 0.85)'
  ctx.lineWidth = 0.45
  for (const sx of [-1, 1] as const) {
    ell(ctx, sx * ex, eyeY, r - 0.55, r - 0.55)
    ctx.stroke()
  }
  // bridge
  ctx.strokeStyle = 'rgba(88, 70, 58, 0.92)'
  ctx.lineWidth = 0.85
  ctx.beginPath()
  ctx.moveTo(-0.9, eyeY - 0.5)
  ctx.quadraticCurveTo(0, eyeY + 0.9, 0.9, eyeY - 0.5)
  ctx.stroke()
  // temples to the ears
  for (const sx of [-1, 1] as const) {
    ctx.beginPath()
    ctx.moveTo(sx * (ex + r - 0.2), eyeY - 0.9)
    ctx.quadraticCurveTo(sx * (ex + r + 2.0), eyeY - 2.2, sx * 11.6, eyeY - 3.6)
    ctx.stroke()
  }
  // glint
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.arc(-ex - 1.1, eyeY - 0.9, 2.4, -2.35, -1.35)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(ex - 1.1, eyeY - 0.9, 2.4, -2.35, -1.35)
  ctx.stroke()
  ctx.restore()
}

function drawBeret(ctx: CanvasRenderingContext2D, headY: number) {
  ctx.save()
  ctx.translate(0.4, headY - 12.1)
  ctx.rotate(-0.19)
  // shadow on the head
  ctx.fillStyle = 'rgba(96, 68, 48, 0.14)'
  ell(ctx, 0.4, 5.6, 10.4, 2.8)
  ctx.fill()
  // crown
  const g = ctx.createLinearGradient(-8, -6, 7, 6)
  g.addColorStop(0, '#C77E90')
  g.addColorStop(0.6, '#AF6679')
  g.addColorStop(1, '#965366')
  ctx.fillStyle = g
  ell(ctx, 0, 0, 10.4, 6.9, -0.05)
  ctx.fill()
  // floppy brim edge
  ctx.fillStyle = '#8E4E60'
  ell(ctx, 0, 4.0, 8.6, 2.6, -0.04)
  ctx.fill()
  ctx.fillStyle = '#B56D7F'
  ell(ctx, 0, 3.2, 9.4, 2.2, -0.04)
  ctx.fill()
  // top nub
  ctx.strokeStyle = '#8E4E60'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(0.4, -6.3)
  ctx.lineTo(0.9, -8.1)
  ctx.stroke()
  // sheen
  ctx.fillStyle = 'rgba(255, 236, 240, 0.30)'
  ell(ctx, -3.4, -2.4, 4.6, 2.1, -0.34)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.ellipse(0, 0, 10.0, 6.5, -0.05, Math.PI * 1.06, Math.PI * 1.72)
  ctx.stroke()
  ctx.restore()
}

function drawSantaHat(ctx: CanvasRenderingContext2D, headY: number, t: number) {
  const base = headY - 6.9
  const wob = Math.sin(t * 1.9) * 0.5
  ctx.save()
  // cone (leans to the right and droops)
  const g = ctx.createLinearGradient(-8, base, 10, headY - 24)
  g.addColorStop(0, '#C9483F')
  g.addColorStop(0.55, '#D8574C')
  g.addColorStop(1, '#B93D36')
  ctx.beginPath()
  ctx.moveTo(-8.6, base + 0.4)
  ctx.bezierCurveTo(-8.2, headY - 16, -3.4, headY - 24.5, 2.6 + wob * 0.6, headY - 26.2)
  ctx.bezierCurveTo(6.6, headY - 27.2, 9.4, headY - 25.2, 9.0 + wob, headY - 22.2)
  ctx.bezierCurveTo(8.4, headY - 24.6, 6.8, headY - 25.2, 4.6, headY - 24.2)
  ctx.bezierCurveTo(0.2, headY - 22.0, 0.0, headY - 12.0, 8.6, base + 0.4)
  ctx.closePath()
  ctx.fillStyle = g
  ctx.fill()
  // fold shading on the left
  ctx.fillStyle = 'rgba(120, 32, 30, 0.16)'
  ctx.beginPath()
  ctx.moveTo(-8.6, base + 0.4)
  ctx.bezierCurveTo(-8.2, headY - 16, -3.4, headY - 24.5, 2.6 + wob * 0.6, headY - 26.2)
  ctx.bezierCurveTo(-1.2, headY - 23.0, -4.0, headY - 15.0, -4.4, base + 0.4)
  ctx.closePath()
  ctx.fill()
  // white fur band — 두툼하게, 아래는 폼폼처럼 울퉁불퉁
  ctx.fillStyle = '#FFFBF2'
  ctx.beginPath()
  ctx.moveTo(-9.9, base - 1.6)
  ctx.quadraticCurveTo(0, base - 3.4, 9.9, base - 1.6)
  ctx.lineTo(9.9, base + 2.6)
  ctx.quadraticCurveTo(8.2, base + 4.6, 6.6, base + 2.9)
  ctx.quadraticCurveTo(4.8, base + 4.8, 3.0, base + 2.9)
  ctx.quadraticCurveTo(1.2, base + 4.8, -0.6, base + 2.9)
  ctx.quadraticCurveTo(-2.4, base + 4.8, -4.2, base + 2.9)
  ctx.quadraticCurveTo(-6.0, base + 4.8, -7.8, base + 2.9)
  ctx.quadraticCurveTo(-9.2, base + 4.4, -9.9, base + 2.4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(226, 214, 198, 0.4)'
  for (let i = 0; i < 5; i++) {
    ell(ctx, -7.2 + i * 3.6, base + 1.9, 1.6, 0.9)
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(206, 190, 172, 0.45)'
  ctx.lineWidth = 0.55
  ctx.beginPath()
  ctx.moveTo(-9.9, base - 1.6)
  ctx.quadraticCurveTo(0, base - 3.4, 9.9, base - 1.6)
  ctx.stroke()
  // pompom
  const px = 8.6 + wob * 1.4
  const py = headY - 23.4
  ctx.fillStyle = '#FFFBF2'
  ell(ctx, px, py, 3.3, 3.1)
  ctx.fill()
  ctx.fillStyle = 'rgba(226, 214, 198, 0.5)'
  ell(ctx, px + 0.8, py + 1.0, 2.0, 1.6)
  ctx.fill()
  ctx.restore()
}

function drawScarf(ctx: CanvasRenderingContext2D, headY: number, headR: number, t: number) {
  const y = neckY(headY, headR) - 0.8
  const sway = Math.sin(t * 2.1) * 0.35
  ctx.save()
  // neck shadow
  ctx.fillStyle = 'rgba(96, 68, 48, 0.12)'
  ell(ctx, 0, y + 3.4, 9.6, 2.4)
  ctx.fill()

  // tail that hangs down the chest (front side)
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
  // knit ribs
  ctx.strokeStyle = 'rgba(168, 92, 80, 0.38)'
  ctx.lineWidth = 0.55
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.moveTo(-1.7 + i * 1.7, 1.2)
    ctx.lineTo(-1.7 + i * 1.7, 13.2)
    ctx.stroke()
  }
  // cream bands
  ctx.fillStyle = 'rgba(255, 249, 240, 0.55)'
  ctx.fillRect(-2.9, 3.4, 5.9, 1.15)
  ctx.fillRect(-2.9, 8.6, 5.9, 1.15)
  ctx.strokeStyle = 'rgba(168, 92, 80, 0.35)'
  ctx.lineWidth = 0.55
  ctx.beginPath()
  ctx.moveTo(-3.0, 1.2)
  ctx.lineTo(3.1, 1.1)
  ctx.stroke()
  // tassels
  ctx.strokeStyle = '#C97365'
  ctx.lineWidth = 0.75
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath()
    ctx.moveTo(i * 1.7, 13.6)
    ctx.lineTo(i * 1.9, 16.0)
    ctx.stroke()
    ctx.fillStyle = '#E9A195'
    ell(ctx, i * 1.9, 16.4, 0.8, 1.0)
    ctx.fill()
  }
  ctx.restore()

  // knitted wrap — two soft loops so it reads as wool, not a bar
  const g = ctx.createLinearGradient(0, y - 3.4, 0, y + 3.4)
  g.addColorStop(0, '#F0AC9C')
  g.addColorStop(0.45, '#E49181')
  g.addColorStop(1, '#C97365')
  ctx.fillStyle = g
  rr(ctx, -9.6, y - 3.2, 19.2, 6.2, 3.1)
  ctx.fill()
  // second loop (slightly forward, adds the wrapped look)
  ctx.fillStyle = 'rgba(206, 120, 105, 0.55)'
  ctx.beginPath()
  ctx.moveTo(-8.4, y + 0.6)
  ctx.quadraticCurveTo(0, y + 3.6, 9.2, y + 0.6)
  ctx.quadraticCurveTo(9.4, y + 3.4, 8.6, y + 3.6)
  ctx.quadraticCurveTo(0, y + 6.2, -8.0, y + 3.6)
  ctx.closePath()
  ctx.fill()
  // knit ribs
  ctx.strokeStyle = 'rgba(168, 92, 80, 0.38)'
  ctx.lineWidth = 0.55
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath()
    ctx.moveTo(i * 2.05, y - 2.6)
    ctx.lineTo(i * 2.15, y + 2.4)
    ctx.stroke()
  }
  // cream stripe + woolly top edge
  ctx.fillStyle = 'rgba(255, 249, 240, 0.42)'
  ctx.fillRect(-8.6, y - 0.9, 17.2, 1.05)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(-8.4, y - 2.3)
  ctx.quadraticCurveTo(0, y - 3.6, 8.4, y - 2.3)
  ctx.stroke()
  ctx.restore()
}

/* ------------------------------------------------------------ winter decor */

export interface WinterDecorOpts {
  /** 애니메이션 시간(초) */
  t: number
  /** 겨울 시즌이 아니면 그리지 않는다. 기본 winterNow() */
  enabled?: boolean
  /** 스튜디오 꾸미기 단계 — 1 이상이면 미니 트리도 세운다 */
  decorLv?: number
  /** 벽면 폭(기본 390) */
  width?: number
}

/** 벽면 미니 크리스마스 리스 중심 — 프레임과 배경천 사이의 빈 벽 */
export const WREATH = { x: 199, y: 167, r: 20.5 }

/**
 * 12월 스튜디오 벽면 장식: 미니 리스(초록 잎 + 빨간 열매 + 금색 리본),
 * 꾸미기 1단계 이상이면 문 옆 미니 트리까지. 벽·바닥이 그려진 뒤, 가구보다 먼저 부른다.
 */
export function drawWinterDecor(ctx: CanvasRenderingContext2D, o: WinterDecorOpts) {
  if (!(o.enabled ?? winterNow())) return
  const t = o.t
  const decorLv = o.decorLv ?? 0
  drawWreath(ctx, t)
  if (decorLv >= 1) drawMiniTree(ctx, 88, 251, t)
}

function drawWreath(ctx: CanvasRenderingContext2D, t: number) {
  const { x, y, r } = WREATH
  const sway = Math.sin(t * 1.1) * 0.035
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(sway)
  // hanger + shadow
  ctx.strokeStyle = 'rgba(160, 128, 96, 0.55)'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(0, -r - 1.5)
  ctx.lineTo(0, -r - 6.5)
  ctx.stroke()
  ctx.fillStyle = 'rgba(120, 88, 58, 0.12)'
  ell(ctx, 0.8, 1.6, r + 0.8, r + 0.4)
  ctx.fill()

  // base ring so no wallpaper shows through gaps
  ctx.strokeStyle = '#4E7A5D'
  ctx.lineWidth = 7.6
  ctx.beginPath()
  ctx.arc(0, 0, r - 3.2, 0, TAU)
  ctx.stroke()

  // leaves around the ring
  const greens = ['#6FA37A', '#5D8F69', '#7FB288', '#54855F']
  const n = 22
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.sin(i * 1.7) * 0.05
    const len = 6.4 + ((i * 37) % 5) * 0.55
    const lx = Math.cos(a) * (r - 3.4)
    const ly = Math.sin(a) * (r - 3.4)
    leaf(ctx, lx, ly, len, 2.5, a + Math.PI / 2 + 0.22, greens[i % greens.length])
  }
  // inner leaves for depth
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.31
    const lx = Math.cos(a) * (r - 7.4)
    const ly = Math.sin(a) * (r - 7.4)
    leaf(ctx, lx, ly, 5.2, 2.0, a + Math.PI / 2 - 0.3, 'rgba(84, 133, 95, 0.85)')
  }
  // frost highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.arc(0, 0, r + 0.4, Math.PI * 1.12, Math.PI * 1.55)
  ctx.stroke()

  // berries
  const berries: [number, number][] = [[-0.94, -0.34], [-0.62, 0.78], [0.72, 0.68], [0.98, -0.22], [0.16, -0.98]]
  for (const [bx, by] of berries) {
    const px = bx * (r - 3.0)
    const py = by * (r - 3.0)
    ctx.fillStyle = '#C0504B'
    ell(ctx, px, py, 1.9, 1.9)
    ctx.fill()
    ctx.fillStyle = 'rgba(255, 226, 214, 0.85)'
    ell(ctx, px - 0.55, py - 0.65, 0.65, 0.6)
    ctx.fill()
  }

  // gold ribbon bow at the bottom
  const by = r - 0.6
  ctx.save()
  ctx.translate(0, by)
  for (const dir of [-1, 1] as const) {
    // tails
    ctx.fillStyle = '#C08F3C'
    ctx.beginPath()
    ctx.moveTo(-0.4, 0.8)
    ctx.lineTo(dir * 2.4, 6.4)
    ctx.lineTo(dir * 3.8, 5.2)
    ctx.lineTo(dir * 1.2, 0.9)
    ctx.closePath()
    ctx.fill()
    // loops
    ctx.fillStyle = '#DDB05A'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(dir * 2.2, -3.8, dir * 6.0, -3.1, dir * 5.4, 0.2)
    ctx.bezierCurveTo(dir * 5.0, 2.8, dir * 2.0, 2.6, 0, 0)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(150, 108, 40, 0.5)'
    ctx.lineWidth = 0.45
    ctx.stroke()
    // inner sheen of each loop
    ctx.fillStyle = '#EFCB7C'
    ctx.beginPath()
    ctx.moveTo(dir * 1.3, -0.3)
    ctx.bezierCurveTo(dir * 2.6, -2.2, dir * 4.4, -1.9, dir * 4.6, -0.2)
    ctx.bezierCurveTo(dir * 3.6, -0.6, dir * 2.2, 0.1, dir * 1.3, -0.3)
    ctx.closePath()
    ctx.fill()
  }
  // knot
  ctx.fillStyle = '#E9C470'
  rr(ctx, -1.5, -1.6, 3.0, 3.2, 1.3)
  ctx.fill()
  ctx.strokeStyle = 'rgba(150, 108, 40, 0.55)'
  ctx.lineWidth = 0.5
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 244, 214, 0.75)'
  ell(ctx, -0.4, -0.6, 0.6, 0.5)
  ctx.fill()
  ctx.restore()

  // two tiny sparkles so the wall stays soft
  for (let i = 0; i < 2; i++) {
    const a = t * 0.8 + i * 2.1
    const sx = Math.cos(i * 3.1 + 1) * (r + 7)
    const sy = Math.sin(i * 2.3 + 0.7) * (r + 6)
    const al = 0.18 + 0.16 * (0.5 + 0.5 * Math.sin(a))
    ctx.fillStyle = `rgba(255, 250, 232, ${al})`
    ell(ctx, sx, sy, 1.5, 1.5)
    ctx.fill()
  }
  ctx.restore()
}

function drawMiniTree(ctx: CanvasRenderingContext2D, x: number, base: number, t: number) {
  const sway = Math.sin(t * 0.9) * 0.018
  ctx.save()
  ctx.translate(x, base)
  ctx.rotate(sway)

  // shadow
  ctx.fillStyle = 'rgba(120, 88, 58, 0.13)'
  ell(ctx, 0, 0.6, 9.0, 2.1)
  ctx.fill()

  // pot (trapezoid with a rim)
  ctx.fillStyle = '#D98E78'
  ctx.beginPath()
  ctx.moveTo(-5.6, -7.4)
  ctx.lineTo(5.6, -7.4)
  ctx.lineTo(4.0, 0.2)
  ctx.quadraticCurveTo(0, 1.0, -4.0, 0.2)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#E9A38C'
  ctx.beginPath()
  ctx.moveTo(-6.2, -8.6)
  ctx.lineTo(6.2, -8.6)
  ctx.lineTo(5.6, -6.6)
  ctx.lineTo(-5.6, -6.6)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(168, 100, 82, 0.45)'
  ctx.lineWidth = 0.55
  ctx.beginPath()
  ctx.moveTo(-5.6, -6.6)
  ctx.lineTo(5.6, -6.6)
  ctx.stroke()

  // three fir tiers: apex up, softly scalloped hem
  const tiers: { apex: number; bottom: number; hw: number }[] = [
    { apex: -25.5, bottom: -7.8, hw: 11.2 },
    { apex: -32.5, bottom: -15.5, hw: 8.6 },
    { apex: -39.0, bottom: -23.2, hw: 6.0 },
  ]
  for (const tier of tiers) {
    const { apex, bottom, hw } = tier
    const g = ctx.createLinearGradient(-hw, apex, hw, bottom)
    g.addColorStop(0, '#5E8E69')
    g.addColorStop(0.5, '#76A87E')
    g.addColorStop(1, '#4F7C5B')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(-hw, bottom)
    // scalloped hem: three soft dips
    for (let i = 0; i < 3; i++) {
      const x0 = -hw + (i * hw * 2) / 3
      const x1 = -hw + ((i + 1) * hw * 2) / 3
      ctx.quadraticCurveTo((x0 + x1) / 2, bottom - 1.9, x1, bottom + 0.25)
    }
    ctx.quadraticCurveTo(hw * 0.55, bottom - (bottom - apex) * 0.45, 0, apex)
    ctx.quadraticCurveTo(-hw * 0.55, bottom - (bottom - apex) * 0.45, -hw, bottom)
    ctx.closePath()
    ctx.fill()
    // left-side shading
    ctx.fillStyle = 'rgba(38, 74, 52, 0.13)'
    ctx.beginPath()
    ctx.moveTo(-hw, bottom)
    ctx.quadraticCurveTo(-hw * 0.55, bottom - (bottom - apex) * 0.45, 0, apex)
    ctx.quadraticCurveTo(-hw * 0.3, bottom - (bottom - apex) * 0.3, -hw * 0.45, bottom + 0.2)
    ctx.quadraticCurveTo(-hw * 0.75, bottom + 0.3, -hw, bottom)
    ctx.closePath()
    ctx.fill()
    // snow dust along the hem
    ctx.strokeStyle = 'rgba(255, 253, 246, 0.62)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(-hw * 0.94, bottom + 0.4)
    for (let i = 0; i < 3; i++) {
      const x0 = -hw * 0.94 + (i * hw * 1.88) / 3
      const x1 = -hw * 0.94 + ((i + 1) * hw * 1.88) / 3
      ctx.quadraticCurveTo((x0 + x1) / 2, bottom - 1.4, x1, bottom + 0.55)
    }
    ctx.stroke()
  }

  // star on top
  ctx.fillStyle = '#E8C36A'
  const sy = -41.4
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2
    const rr2 = i % 2 === 0 ? 3.1 : 1.35
    const px = Math.cos(a) * rr2
    const py = sy + Math.sin(a) * rr2
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 248, 220, 0.7)'
  ell(ctx, -0.5, sy - 0.4, 0.9, 0.9)
  ctx.fill()

  // ornaments tucked inside the tiers
  const orn: [number, number, string][] = [
    [-4.6, -11.4, '#E98A80'],
    [3.8, -13.2, '#F2D07C'],
    [-2.6, -19.4, '#A8D8C4'],
    [2.4, -21.8, '#E98A80'],
    [-1.2, -26.6, '#F2D07C'],
  ]
  for (const [ox, oy, col] of orn) {
    ctx.fillStyle = col
    ell(ctx, ox, oy, 1.75, 1.75)
    ctx.fill()
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'
    ell(ctx, ox - 0.5, oy - 0.55, 0.55, 0.5)
    ctx.fill()
  }
  ctx.restore()
}

export interface SnowfallOpts {
  t: number
  width?: number
  height?: number
  /** 눈송이 개수(기본 16). 많을수록 눈발이 굵어진다 */
  count?: number
  /** 전체 불투명도 배율(기본 1) */
  intensity?: number
  /** 겨울 시즌이 아니면 그리지 않는다. 기본 winterNow() */
  enabled?: boolean
}

/**
 * 은은하게 떨어지는 반투명 눈송이. 스튜디오 앞 레이어에 아주 옅게 깔아
 * 손님·가구를 가리지 않으면서 12월 분위기만 더한다. 입자는 시간에서 바로 계산해 상태가 없다.
 */
export function drawSnowfall(ctx: CanvasRenderingContext2D, o: SnowfallOpts) {
  if (!(o.enabled ?? winterNow())) return
  const W = o.width ?? 390
  const H = o.height ?? 900
  const n = o.count ?? 18
  const k = (o.intensity ?? 1) * 0.95
  ctx.save()
  for (let i = 0; i < n; i++) {
    const seed = i * 0.61803398875
    const speed = 0.028 + (i % 5) * 0.006
    const p = (seed + o.t * speed) % 1
    const y = p * H
    const drift = Math.sin(o.t * 0.45 + i * 1.7) * (5 + (i % 3) * 3)
    const x = ((i * 47.3 + seed * 210) % W) + drift
    const depth = 0.45 + ((i * 13) % 7) / 12
    const r = (0.85 + ((i * 7) % 5) * 0.34) * depth
    const a = Math.min(0.7, 0.3 + ((i * 11) % 5) * 0.08) * k
    const fade = Math.min(1, Math.min(y, H - y) / 60)
    ctx.globalAlpha = a * (0.5 + 0.5 * fade)
    ctx.fillStyle = '#FFFDF8'
    ell(ctx, x, y, r, r)
    ctx.fill()
    if (r > 1.25) {
      // 작은 눈송이 결정: 네 갈래
      ctx.strokeStyle = 'rgba(255, 253, 248, 0.85)'
      ctx.lineWidth = 0.32
      ctx.beginPath()
      ctx.moveTo(x - r * 1.9, y)
      ctx.lineTo(x + r * 1.9, y)
      ctx.moveTo(x, y - r * 1.9)
      ctx.lineTo(x, y + r * 1.9)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
  ctx.restore()
}
