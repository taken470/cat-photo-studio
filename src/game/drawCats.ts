import type { Species } from './data'
import { drawCatAccessory, type AccessoryId } from './costumes'

export type Pose = 'walk' | 'stand' | 'sit' | 'photo'

export interface CatDrawOpts {
  sp: Species
  s: number
  t: number
  facing: 1 | -1
  pose: Pose
  blink?: number // 0 open, 1 closed
  happy?: boolean
  role?: 'recep' | 'shooter' | 'retouch' | 'print' | 'golden'
  alpha?: number
  /** 손님 소품(나비넥타이·리본·안경·베레모·산타모자·목도리) — 없으면 맨얼굴 */
  accessory?: AccessoryId | null
}

const TAU = Math.PI * 2

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU)
}

function limb(ctx: CanvasRenderingContext2D, pts: [number, number][], w: number, color: string) {
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length - 1; i++) {
    const xc = (pts[i][0] + pts[i + 1][0]) / 2
    const yc = (pts[i][1] + pts[i + 1][1]) / 2
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc)
  }
  const last = pts[pts.length - 1]
  ctx.lineTo(last[0], last[1])
  ctx.lineWidth = w
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.stroke()
}

/** Cute chibi cat, feet at (0,0), drawn upward (negative y). */
export function drawCat(ctx: CanvasRenderingContext2D, o: CatDrawOpts) {
  const { sp, s, t, facing, pose, role, happy } = o
  const blink = o.blink ?? 0
  const walk = pose === 'walk'
  const sit = pose === 'sit' || pose === 'photo'
  const bob = walk ? Math.abs(Math.sin(t * 8.4)) * 2.1 : Math.sin(t * 2.2) * 0.7
  const golden = role === 'golden'
  const fur = golden ? '#F6C453' : sp.fur
  const furDark = golden ? '#D9A128' : sp.furDark
  const patch = golden ? '#FFE7A6' : sp.patch
  const eyeCol = golden ? '#5C4A1E' : sp.eye

  ctx.save()
  ctx.globalAlpha = o.alpha ?? 1

  // shadow
  ctx.fillStyle = 'rgba(94, 72, 56, 0.16)'
  ell(ctx, 0, 1.5, (sit ? 15 : 13) * s, 4.2 * s)
  ctx.fill()

  ctx.scale(facing * s, s)
  const baseY = sit ? -2 : -bob * 0.6

  // tail behind
  const wag = Math.sin(t * 3.1 + 1) * 0.5
  const tailUp = sit ? -1 : 0
  const tipX = -24 - wag * 3
  const tipY = baseY - (sit ? 12 : 16) + tailUp * 3
  limb(
    ctx,
    [
      [-9, baseY - 8],
      [-16, baseY - 9 + wag * 2],
      [tipX + 4, tipY + 3],
      [tipX, tipY],
    ],
    5.5,
    fur,
  )
  ctx.fillStyle = patch
  ell(ctx, tipX, tipY, 2.6, 2.6)
  ctx.fill()

  // body
  const bodyTop = baseY - (sit ? 26 : 24)
  let bodyPath: () => void
  if (sit) {
    bodyPath = () => {
      ctx.beginPath()
      ctx.moveTo(-11.5, baseY)
      ctx.bezierCurveTo(-15, baseY - 12, -11, bodyTop, 0, bodyTop)
      ctx.bezierCurveTo(11, bodyTop, 15, baseY - 12, 11.5, baseY)
      ctx.closePath()
    }
  } else {
    bodyPath = () => rr(ctx, -10.5, bodyTop, 21, -bodyTop + baseY - 1, 9)
  }
  bodyPath()
  ctx.fillStyle = fur
  ctx.fill()
  ctx.lineWidth = 1.1
  ctx.strokeStyle = 'rgba(96, 68, 48, 0.16)'
  ctx.stroke()

  // legs / paws
  if (!sit) {
    ctx.fillStyle = fur
    rr(ctx, -8.5, baseY - 9, 6, 9.5, 3)
    ctx.fill()
    rr(ctx, 2.5, baseY - 9, 6, 9.5, 3)
    ctx.fill()
    ctx.fillStyle = patch
    ell(ctx, -5.5, baseY - 0.6, 3.4, 2.2)
    ctx.fill()
    ell(ctx, 5.5, baseY - 0.6, 3.4, 2.2)
    ctx.fill()
  } else {
    // front paws
    ctx.fillStyle = patch
    ell(ctx, -6, baseY - 3, 4, 3)
    ctx.fill()
    ell(ctx, 6, baseY - 3, 4, 3)
    ctx.fill()
    // curled tail tip near feet
    ctx.strokeStyle = furDark
    ctx.globalAlpha = (o.alpha ?? 1) * 0.5
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(11, baseY - 1)
    ctx.quadraticCurveTo(17, baseY - 4, 15, baseY - 8)
    ctx.stroke()
    ctx.globalAlpha = o.alpha ?? 1
  }

  // pattern clipped to body
  ctx.save()
  bodyPath()
  ctx.clip()
  drawPattern(ctx, sp, baseY, bodyTop, patch, furDark, golden)
  ctx.restore()

  // fluffy silhouette
  if (sp.fluff >= 0.9 && !golden) {
    ctx.fillStyle = fur
    const n = 11
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU
      const cx = Math.cos(a) * 10.5
      const cy = baseY - 13 + Math.sin(a) * 12.5
      ell(ctx, cx, cy, 3.1, 3.1)
      ctx.fill()
    }
  }

  // staff apron
  if (role && role !== 'golden') {
    const apronCol = { recep: '#F7B8C4', shooter: '#A9D6C2', retouch: '#B7C6EF', print: '#F5D49B' }[role]
    ctx.fillStyle = apronCol
    ctx.beginPath()
    ctx.moveTo(-8.5, baseY - (sit ? 18 : 17))
    ctx.lineTo(8.5, baseY - (sit ? 18 : 17))
    ctx.lineTo(9.5, baseY - 1.5)
    ctx.lineTo(-9.5, baseY - 1.5)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.fillRect(-7, baseY - (sit ? 14 : 13), 14, 1.4)
    ctx.beginPath()
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.arc(0, baseY - (sit ? 16 : 15), 1.5, 0, TAU)
    ctx.fill()
  }
  if (golden) {
    ctx.fillStyle = 'rgba(255, 245, 200, 0.9)'
    ctx.beginPath()
    ctx.moveTo(-7, baseY - 6)
    ctx.lineTo(0, baseY - 12)
    ctx.lineTo(7, baseY - 6)
    ctx.closePath()
    ctx.fill()
  }

  // head
  const headY = baseY - (sit ? 33 : 33.5)
  const headR = 12.6
  ctx.fillStyle = fur
  ell(ctx, 0, headY, headR, headR * 0.94)
  ctx.fill()
  ctx.lineWidth = 1.1
  ctx.strokeStyle = 'rgba(96, 68, 48, 0.16)'
  ctx.stroke()

  // ears
  const foldEar = sp.id === 'scottish'
  const earJitter = Math.sin(t * 2.6) * 0.02
  for (const side of [-1, 1] as const) {
    ctx.save()
    ctx.translate(side * 8.6, headY - 8.2)
    ctx.rotate(side * (foldEar ? 0.5 : 0.16 + earJitter))
    ctx.fillStyle = fur
    ctx.beginPath()
    if (foldEar) {
      ctx.ellipse(0, 0, 4.6, 3.4, 0, 0, TAU)
    } else {
      ctx.moveTo(-4.4, 3.6)
      ctx.lineTo(0, -5.6)
      ctx.lineTo(4.6, 3.2)
      ctx.closePath()
    }
    ctx.fill()
    ctx.fillStyle = 'rgba(244, 168, 168, 0.75)'
    ctx.beginPath()
    if (foldEar) {
      ctx.ellipse(0, 0.4, 2.6, 1.7, 0, 0, TAU)
    } else {
      ctx.moveTo(-2.4, 2.4)
      ctx.lineTo(0, -2.6)
      ctx.lineTo(2.5, 2.2)
      ctx.closePath()
    }
    ctx.fill()
    ctx.restore()
  }

  // head pattern
  ctx.save()
  ell(ctx, 0, headY, headR, headR * 0.94)
  ctx.clip()
  drawHeadPattern(ctx, sp, headY, patch, furDark, golden)
  ctx.restore()

  // muzzle
  ctx.fillStyle = patch
  ell(ctx, 0, headY + 4.4, 6.2, 4.4)
  ctx.fill()

  // eyes
  const eyeY = headY + 0.4
  const ex = 5.1
  const closed = blink > 0.55
  if (closed) {
    ctx.strokeStyle = '#5B4636'
    ctx.lineWidth = 1.5
    ctx.lineCap = 'round'
    for (const sx of [-1, 1] as const) {
      ctx.beginPath()
      ctx.arc(sx * ex, eyeY + 0.6, 3.1, Math.PI * 1.15, Math.PI * 1.85)
      ctx.stroke()
    }
  } else {
    for (const sx of [-1, 1] as const) {
      ctx.fillStyle = '#FFFDF8'
      ell(ctx, sx * ex, eyeY, 3.4, 4.1)
      ctx.fill()
      ctx.fillStyle = eyeCol
      ell(ctx, sx * ex, eyeY + 0.2, 2.5, 3.2)
      ctx.fill()
      ctx.fillStyle = '#3B2C22'
      ell(ctx, sx * ex, eyeY + 0.4, 1.4, 2.1)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ell(ctx, sx * ex - 0.9, eyeY - 1.3, 1.0, 1.2)
      ctx.fill()
    }
  }

  // blush — 촬영 직후(happy)에는 한결 진하게 발그레
  ctx.fillStyle = happy ? 'rgba(244, 142, 146, 0.55)' : 'rgba(244, 150, 150, 0.35)'
  ell(ctx, -8.8, headY + 4.6, happy ? 3.1 : 2.6, happy ? 2.0 : 1.7)
  ctx.fill()
  ell(ctx, 8.8, headY + 4.6, happy ? 3.1 : 2.6, happy ? 2.0 : 1.7)
  ctx.fill()

  // nose + mouth
  ctx.fillStyle = sp.nose
  ctx.beginPath()
  ctx.moveTo(-1.5, headY + 3.5)
  ctx.lineTo(1.5, headY + 3.5)
  ctx.lineTo(0, headY + 4.9)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#6B5245'
  ctx.lineWidth = 0.9
  ctx.lineCap = 'round'
  if (happy) {
    ctx.beginPath()
    ctx.arc(0, headY + 5.3, 2.4, 0.15 * Math.PI, 0.85 * Math.PI)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.moveTo(0, headY + 4.9)
    ctx.lineTo(0, headY + 5.8)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(-1.5, headY + 5.8, 1.5, 0, Math.PI * 0.9)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(1.5, headY + 5.8, 1.5, Math.PI * 0.1, Math.PI)
    ctx.stroke()
  }

  // whiskers
  ctx.strokeStyle = 'rgba(110, 88, 72, 0.45)'
  ctx.lineWidth = 0.7
  for (const sx of [-1, 1] as const) {
    ctx.beginPath()
    ctx.moveTo(sx * 4.6, headY + 5.2)
    ctx.quadraticCurveTo(sx * 9, headY + 4.6, sx * 12, headY + 3.4)
    ctx.moveTo(sx * 4.6, headY + 6.2)
    ctx.quadraticCurveTo(sx * 9, headY + 6.6, sx * 12.2, headY + 6.8)
    ctx.stroke()
  }

  // accessories
  if (sp.special === 'crown') {
    ctx.fillStyle = '#F5C243'
    ctx.beginPath()
    ctx.moveTo(-7, headY - 7.4)
    ctx.lineTo(-6.4, headY - 14.2)
    ctx.lineTo(-2.6, headY - 10.4)
    ctx.lineTo(0, headY - 15.2)
    ctx.lineTo(2.6, headY - 10.4)
    ctx.lineTo(6.4, headY - 14.2)
    ctx.lineTo(7, headY - 7.4)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#D9A128'
    ctx.lineWidth = 0.8
    ctx.stroke()
    ctx.fillStyle = '#F07C8A'
    ell(ctx, 0, headY - 9.2, 1.5, 1.5)
    ctx.fill()
    ctx.fillStyle = '#7FC8D8'
    ell(ctx, -4.6, headY - 8.8, 1.1, 1.1)
    ctx.fill()
    ell(ctx, 4.6, headY - 8.8, 1.1, 1.1)
    ctx.fill()
  }
  if (sp.special === 'shades') {
    ctx.fillStyle = '#3A3A46'
    rr(ctx, -8.6, headY - 3.6, 6.6, 6.2, 2.6)
    ctx.fill()
    rr(ctx, 2.0, headY - 3.6, 6.6, 6.2, 2.6)
    ctx.fill()
    ctx.strokeStyle = '#3A3A46'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(-2, headY - 1.4)
    ctx.quadraticCurveTo(0, headY - 2.6, 2, headY - 1.4)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.beginPath()
    ctx.moveTo(-7.6, headY - 2.6)
    ctx.lineTo(-4.4, headY - 2.6)
    ctx.lineTo(-6.2, headY + 0.6)
    ctx.lineTo(-7.8, headY + 0.2)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(3.0, headY - 2.6)
    ctx.lineTo(6.2, headY - 2.6)
    ctx.lineTo(4.6, headY + 0.6)
    ctx.lineTo(2.8, headY + 0.2)
    ctx.closePath()
    ctx.fill()
  }

  // staff headset / glasses
  if (role === 'recep') {
    ctx.strokeStyle = '#6B6B7A'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(0, headY - 1, 12.2, Math.PI * 1.05, Math.PI * 1.62)
    ctx.stroke()
    ctx.fillStyle = '#4E4E5C'
    ell(ctx, -10.4, headY + 2.6, 2.2, 3)
    ctx.fill()
    ctx.strokeStyle = '#4E4E5C'
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(-8.6, headY + 4.6)
    ctx.quadraticCurveTo(-4, headY + 7.4, -1.6, headY + 6)
    ctx.stroke()
  }
  if (role === 'retouch') {
    ctx.strokeStyle = '#6E7BA8'
    ctx.lineWidth = 0.9
    for (const sx of [-1, 1] as const) {
      ctx.beginPath()
      ctx.arc(sx * 5.1, eyeY, 4.1, 0, TAU)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(-1, eyeY)
    ctx.lineTo(1, eyeY)
    ctx.stroke()
  }
  if (role === 'shooter') {
    ctx.strokeStyle = '#C1584F'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(-6, headY + 8.4)
    ctx.quadraticCurveTo(0, headY + 15, 6, headY + 8.4)
    ctx.stroke()
  }
  if (role === 'print') {
    ctx.fillStyle = '#FFFDF6'
    ctx.save()
    ctx.translate(8.4, headY + 7.2)
    ctx.rotate(0.18)
    ctx.fillRect(-2.6, -3.4, 5.2, 4.4)
    ctx.restore()
  }

  // 손님 소품 — 머리·턱·목 좌표(headY, headR)를 그대로 넘겨 정확히 붙인다
  if (o.accessory) {
    drawCatAccessory(ctx, { id: o.accessory, headY, headR, pose, t })
  }

  ctx.restore()

  // photo pose: tiny arms raised (drawn after restore? inside facing scale is fine)
  if (pose === 'photo') {
    ctx.save()
    ctx.scale(facing * s, s)
    ctx.strokeStyle = furDark
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    for (const sx of [-1, 1] as const) {
      ctx.beginPath()
      ctx.moveTo(sx * 10, baseY - 14)
      ctx.quadraticCurveTo(sx * 16, baseY - 20, sx * 13, baseY - 26)
      ctx.stroke()
      ctx.fillStyle = fur
      ctx.beginPath()
      ctx.arc(sx * 13, baseY - 26, 2.6, 0, TAU)
      ctx.fill()
    }
    ctx.restore()
  }
}

function drawPattern(
  ctx: CanvasRenderingContext2D,
  sp: Species,
  baseY: number,
  bodyTop: number,
  patch: string,
  furDark: string,
  golden: boolean,
) {
  const h = baseY - bodyTop
  if (golden) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ell(ctx, -4, bodyTop + h * 0.4, 6, 8)
    ctx.fill()
    return
  }
  switch (sp.pattern) {
    case 'tabby': {
      ctx.strokeStyle = furDark
      ctx.lineWidth = 1.8
      ctx.lineCap = 'round'
      for (let i = 0; i < 3; i++) {
        ctx.beginPath()
        ctx.moveTo(-11, baseY - 8 - i * 5)
        ctx.quadraticCurveTo(-4, baseY - 10 - i * 5, 2, baseY - 8 - i * 5)
        ctx.stroke()
      }
      ctx.fillStyle = patch
      ell(ctx, 2, baseY - 9, 6, 5)
      ctx.fill()
      break
    }
    case 'calico': {
      ctx.fillStyle = sp.patch
      ell(ctx, -7, baseY - 17, 7, 8)
      ctx.fill()
      ctx.fillStyle = '#514049'
      ell(ctx, 7, baseY - 9, 6, 5.5)
      ctx.fill()
      ctx.fillStyle = '#514049'
      ell(ctx, -9, baseY - 5, 4.5, 3.6)
      ctx.fill()
      break
    }
    case 'tuxedo': {
      ctx.fillStyle = patch
      ell(ctx, 0, baseY - 10, 6.2, 10)
      ctx.fill()
      break
    }
    case 'siamese': {
      ctx.fillStyle = sp.patch
      ctx.globalAlpha *= 0.9
      ell(ctx, 0, baseY - 3, 9, 4)
      ctx.fill()
      ctx.globalAlpha /= 0.9
      break
    }
    case 'spots': {
      ctx.fillStyle = sp.patch
      const spots: [number, number, number][] = [
        [-6, baseY - 16, 2.3],
        [4, baseY - 19, 1.8],
        [8, baseY - 11, 2.1],
        [-2, baseY - 8, 1.7],
        [-9, baseY - 9, 1.5],
        [2, baseY - 14, 1.3],
      ]
      for (const [x, y, r] of spots) {
        ell(ctx, x, y, r, r * 0.85)
        ctx.fill()
      }
      break
    }
    case 'fluff': {
      ctx.fillStyle = patch
      ell(ctx, 0, baseY - 8, 7.5, 7)
      ctx.fill()
      break
    }
    case 'black': {
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ell(ctx, -4, baseY - 15, 4.5, 6)
      ctx.fill()
      break
    }
    default:
      ctx.fillStyle = patch
      ell(ctx, 0, baseY - 7, 5.5, 4.5)
      ctx.fill()
  }
}

function drawHeadPattern(
  ctx: CanvasRenderingContext2D,
  sp: Species,
  headY: number,
  patch: string,
  furDark: string,
  golden: boolean,
) {
  if (golden) return
  switch (sp.pattern) {
    case 'tabby': {
      ctx.strokeStyle = furDark
      ctx.lineWidth = 1.5
      ctx.lineCap = 'round'
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath()
        ctx.moveTo(i * 4.4, headY - 12)
        ctx.lineTo(i * 4.4 + (i === 0 ? 0 : i * 0.6), headY - 7.6)
        ctx.stroke()
      }
      break
    }
    case 'calico': {
      ctx.fillStyle = sp.patch
      ctx.beginPath()
      ctx.ellipse(-6.4, headY - 5.4, 6.2, 5.4, -0.4, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#514049'
      ctx.beginPath()
      ctx.ellipse(7.2, headY - 1.2, 5.4, 5, 0.4, 0, TAU)
      ctx.fill()
      break
    }
    case 'tuxedo': {
      ctx.fillStyle = '#F8F4EC'
      ctx.beginPath()
      ctx.moveTo(-4, headY + 1)
      ctx.quadraticCurveTo(0, headY + 9, 4, headY + 1)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'siamese': {
      ctx.fillStyle = sp.patch
      ctx.globalAlpha *= 0.85
      ctx.beginPath()
      ctx.ellipse(0, headY + 2.4, 9.6, 7.4, 0, 0, TAU)
      ctx.fill()
      ctx.globalAlpha /= 0.85
      ctx.fillStyle = sp.patch
      ctx.beginPath()
      ctx.ellipse(-9.4, headY - 7.2, 4.2, 3.6, 0, 0, TAU)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(9.4, headY - 7.2, 4.2, 3.6, 0, 0, TAU)
      ctx.fill()
      break
    }
    case 'spots': {
      ctx.fillStyle = furDark
      for (const [x, y, r] of [
        [-7, headY - 6, 2.1],
        [6.4, headY - 7.4, 1.8],
        [2, headY - 10.4, 1.3],
      ]) {
        ctx.beginPath()
        ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU)
        ctx.fill()
      }
      break
    }
    default:
      break
  }
}
