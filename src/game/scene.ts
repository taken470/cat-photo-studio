import { drawCat } from './drawCats'
import { drawSnowfall, drawWinterDecor } from './costumes'
import { Game, SEAT, queueSlot, type Cat } from './engine'
import { BRANCHES, SPECIES, speciesById } from './data'

export const W = 390
export const H = 640
/** 세로 화면 기준 논리 높이 — 렌더러·탭 판정이 함께 쓰는 값(휴대폰 390×844·PC 430×800 모두 이 비율로 맞춘다) */
export const VIEW_H = 900

const C = {
  wall: '#FFF2DE',
  wallStripe: '#FBE3C6',
  wallLine: '#F6DDBE',
  base: '#EFD0A6',
  floor: '#F7DDB8',
  floorAlt: '#F4D8B2',
  floorLine: '#E4BF95',
  wood: '#E9B181',
  woodDark: '#CF9160',
  woodLight: '#F7D3AD',
  cream: '#FFFBF2',
  peach: '#FFB27D',
  rose: '#F79BA8',
  mint: '#A8D8C4',
  sky: '#A9CDE8',
  butter: '#F8D98A',
  cocoa: '#6B4F3A',
  soft: 'rgba(107,79,58,0.16)',
}

const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif'

const font = (size: number, weight = 700) => `${weight} ${size}px ${FONT}`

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
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a = 0.1) {
  ctx.fillStyle = `rgba(120, 88, 58, ${a})`
  ell(ctx, x, y, rx, ry)
  ctx.fill()
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const rad = i % 2 === 0 ? r : r * 0.38
    const px = Math.cos(a) * rad
    const py = Math.sin(a) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, rot = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(s / 10, s / 10)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, 3)
  ctx.bezierCurveTo(-9, -4, -6, -12, 0, -7)
  ctx.bezierCurveTo(6, -12, 9, -4, 0, 3)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function coin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = '#F7CB55'
  ell(ctx, x, y, r, r)
  ctx.fill()
  ctx.strokeStyle = '#DFA92F'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#FFE79B'
  ell(ctx, x - r * 0.25, y - r * 0.28, r * 0.35, r * 0.26)
  ctx.fill()
  // paw print
  ctx.fillStyle = 'rgba(196, 138, 30, 0.75)'
  ell(ctx, x, y + r * 0.18, r * 0.3, r * 0.24)
  ctx.fill()
  for (const [dx, dy] of [[-0.34, -0.16], [0, -0.3], [0.34, -0.16]]) {
    ell(ctx, x + dx * r, y + dy * r, r * 0.13, r * 0.13)
    ctx.fill()
  }
}

/* ------------------------------------------------------------------ room */

function drawWall(ctx: CanvasRenderingContext2D, g: Game) {
  const s = g.state
  ctx.fillStyle = C.wall
  ctx.fillRect(0, 0, W, 254)
  // wallpaper stripes
  ctx.fillStyle = C.wallStripe
  for (let x = 0; x < W; x += 22) ctx.fillRect(x, 0, 11, 250)
  // top cornice
  ctx.fillStyle = C.base
  ctx.fillRect(0, 0, W, 8)
  // warm light pool
  const grad = ctx.createRadialGradient(210, 90, 30, 210, 120, 280)
  grad.addColorStop(0, 'rgba(255, 236, 200, 0.55)')
  grad.addColorStop(1, 'rgba(255, 236, 200, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, 254)
  // baseboard
  ctx.fillStyle = C.base
  ctx.fillRect(0, 242, W, 12)
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.fillRect(0, 242, W, 2.5)

  if (s.decorLv >= 2) {
    // tiny paw wallpaper dots
    ctx.fillStyle = 'rgba(233, 177, 129, 0.22)'
    for (let y = 70; y < 240; y += 42) {
      for (let x = 8 + ((y / 42) % 2) * 20; x < W; x += 40) {
        ell(ctx, x, y, 2.4, 2)
        ctx.fill()
        for (const [dx, dy] of [[-3, -3.2], [0, -4], [3, -3.2]]) {
          ell(ctx, x + dx, y + dy, 1.1, 1.1)
          ctx.fill()
        }
      }
    }
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, g: Game, yMax: number) {
  ctx.fillStyle = C.floor
  ctx.fillRect(0, 252, W, yMax - 252)
  // perspective planks
  const rows = [252, 268, 290, 318, 352, 394, 444, 502, 570, 646, 730, 830, 940]
  for (let i = 0; i < rows.length - 1; i++) {
    if (i % 2 === 1) {
      ctx.fillStyle = 'rgba(236, 200, 158, 0.35)'
      ctx.fillRect(0, rows[i], W, rows[i + 1] - rows[i])
    }
    ctx.strokeStyle = C.floorLine
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, rows[i] + 0.5)
    ctx.lineTo(W, rows[i] + 0.5)
    ctx.stroke()
  }
  // seams, offset per row
  ctx.strokeStyle = 'rgba(230, 195, 156, 0.75)'
  for (let i = 1; i < rows.length - 1; i++) {
    const y0 = rows[i]
    const y1 = rows[i + 1]
    const off = i % 2 === 0 ? 46 : 108
    for (let x = off; x < W; x += 124) {
      ctx.beginPath()
      ctx.moveTo(x, y0)
      ctx.lineTo(x + (i - 2) * 1.4, y1)
      ctx.stroke()
    }
  }
  // rug shadow + warm vignette
  const vg = ctx.createLinearGradient(0, 252, 0, yMax)
  vg.addColorStop(0, 'rgba(255,255,255,0.18)')
  vg.addColorStop(1, 'rgba(214, 168, 120, 0.16)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 252, W, yMax - 252)
  void g
}

function drawDoor(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const x = 4
  const y = 146
  const w = 68
  const h = 106
  // frame
  ctx.fillStyle = C.base
  rr(ctx, x - 3, y - 4, w + 6, h + 7, 8)
  ctx.fill()
  // leaf
  const grad = ctx.createLinearGradient(x, y, x + w, y + h)
  grad.addColorStop(0, '#F0C79C')
  grad.addColorStop(1, '#E3AE7C')
  ctx.fillStyle = grad
  rr(ctx, x, y, w, h, 6)
  ctx.fill()
  ctx.strokeStyle = 'rgba(160, 112, 74, 0.35)'
  ctx.lineWidth = 1
  ctx.stroke()
  // window
  ctx.fillStyle = '#DBEFF3'
  rr(ctx, x + 12, y + 10, w - 24, 40, 5)
  ctx.fill()
  ctx.strokeStyle = '#F9E7CE'
  ctx.lineWidth = 2.4
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x + w / 2, y + 11)
  ctx.lineTo(x + w / 2, y + 49)
  ctx.moveTo(x + 13, y + 30)
  ctx.lineTo(x + w - 13, y + 30)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.moveTo(x + 16, y + 46)
  ctx.lineTo(x + 28, y + 14)
  ctx.lineTo(x + 34, y + 14)
  ctx.lineTo(x + 22, y + 46)
  ctx.closePath()
  ctx.fill()
  // panel lines
  ctx.strokeStyle = 'rgba(160, 112, 74, 0.22)'
  ctx.lineWidth = 1.2
  rr(ctx, x + 10, y + 58, w - 20, 38, 4)
  ctx.stroke()
  // handle
  ctx.fillStyle = '#E7C177'
  ell(ctx, x + w - 12, y + 74, 3.1, 3.1)
  ctx.fill()
  ctx.strokeStyle = '#C99B4C'
  ctx.lineWidth = 1
  ctx.stroke()

  // bell above the door, rings when a cat enters
  const ring = Math.sin(t * 3.4) * 0.16 + (g.cats.some((c) => c.phase === 'enter') ? Math.sin(t * 18) * 0.3 : 0)
  ctx.save()
  ctx.translate(x + w / 2, y - 12)
  ctx.rotate(ring)
  ctx.strokeStyle = '#B98D5E'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(-5, 0)
  ctx.quadraticCurveTo(0, -12, 5, 0)
  ctx.stroke()
  ctx.fillStyle = '#F0C066'
  ell(ctx, 0, 3, 5.4, 5)
  ctx.fill()
  ctx.fillStyle = '#D7A340'
  ell(ctx, 0, 4.8, 2, 1.6)
  ctx.fill()
  ctx.restore()

  // doormat
  ctx.fillStyle = '#F3CBA6'
  rr(ctx, x + 2, 252, w - 4, 12, 4)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.4)'
  for (let i = 0; i < 3; i++) ctx.fillRect(x + 10 + i * 18, 255, 9, 5)

  // hanging OPEN sign
  ctx.save()
  ctx.translate(x + w + 8, y + 34)
  ctx.rotate(Math.sin(t * 1.6) * 0.07)
  ctx.strokeStyle = '#B98D5E'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, -14)
  ctx.lineTo(0, 0)
  ctx.stroke()
  ctx.fillStyle = '#FFF6E4'
  rr(ctx, -13, 0, 26, 16, 4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(160,112,74,0.4)'
  ctx.stroke()
  ctx.fillStyle = '#C98A5E'
  ctx.font = font(7)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('OPEN', 0, 8.5)
  ctx.restore()
}

function drawSignboard(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const w = 112
  const h = 34
  const x = 112
  const y = 70
  ctx.save()
  ctx.translate(x + w / 2, y + h / 2)
  ctx.rotate(Math.sin(t * 0.9) * 0.012)
  ctx.translate(-(x + w / 2), -(y + h / 2))
  // strings
  ctx.strokeStyle = '#C9A276'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(x + 14, y)
  ctx.lineTo(x + 20, y - 10)
  ctx.moveTo(x + w - 14, y)
  ctx.lineTo(x + w - 20, y - 10)
  ctx.stroke()
  ctx.fillStyle = C.wood
  rr(ctx, x, y, w, h, 7)
  ctx.fill()
  ctx.strokeStyle = C.woodDark
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.25)'
  rr(ctx, x + 4, y + 3, w - 8, 8, 4)
  ctx.fill()
  ctx.fillStyle = '#FFF8EA'
  ctx.font = font(13, 800)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('고양이 사진관', x + w / 2 - 6, y + 15)
  // tiny camera icon
  ctx.fillStyle = '#FFF8EA'
  rr(ctx, x + w - 26, y + 10, 14, 10, 3)
  ctx.fill()
  ctx.fillStyle = C.wood
  ell(ctx, x + w - 19, y + 15, 3.2, 3.2)
  ctx.fill()
  // branch plate
  const branch = BRANCHES[g.state.branchLv]
  ctx.fillStyle = '#FFF8EA'
  rr(ctx, x + w / 2 - 30, y + h - 9, 60, 13, 6)
  ctx.fill()
  ctx.fillStyle = '#A9714B'
  ctx.font = font(8, 800)
  ctx.fillText(branch.short, x + w / 2, y + h - 2.2)
  ctx.restore()
}

function drawFrames(ctx: CanvasRenderingContext2D, g: Game) {
  const s = g.state
  const gold = !!s.shopOwned.frame
  const frames = [
    { x: 86, y: 112, w: 46, h: 40, sp: SPECIES[0].id, rot: -0.03 },
    { x: 138, y: 116, w: 32, h: 28, sp: SPECIES[1].id, rot: 0.04 },
    { x: 138, y: 148, w: 32, h: 28, sp: SPECIES[4].id, rot: -0.02 },
  ]
  if (s.decorLv >= 1) frames.push({ x: 86, y: 156, w: 44, h: 26, sp: SPECIES[2].id, rot: 0.03 })
  for (const f of frames) {
    ctx.save()
    ctx.translate(f.x + f.w / 2, f.y + f.h / 2)
    ctx.rotate(f.rot)
    ctx.fillStyle = 'rgba(120,88,58,0.12)'
    rr(ctx, -f.w / 2 + 2, -f.h / 2 + 2.5, f.w, f.h, 3)
    ctx.fill()
    ctx.fillStyle = gold ? '#E8C36A' : '#F2DCC0'
    rr(ctx, -f.w / 2, -f.h / 2, f.w, f.h, 3)
    ctx.fill()
    ctx.fillStyle = '#FFFDF6'
    rr(ctx, -f.w / 2 + 3, -f.h / 2 + 3, f.w - 6, f.h - 6, 2)
    ctx.fill()
    const sp = speciesById(f.sp)
    ctx.save()
    ctx.translate(0, f.h / 2 - 7)
    drawCat(ctx, { sp, s: (f.h - 12) / 34, t: 0, facing: 1, pose: 'stand', blink: 1 })
    ctx.restore()
    ctx.restore()
  }
  if (gold) {
    star(ctx, 84, 84, 5, '#F5D06B', 0.2)
    star(ctx, 176, 120, 4, '#F5D06B', 0.5)
  }
}

function drawShelf(ctx: CanvasRenderingContext2D, g: Game) {
  const s = g.state
  const x = 282
  const y = 132
  const w = 100
  ctx.fillStyle = 'rgba(120,88,58,0.12)'
  rr(ctx, x + 2, y + 3, w, 8, 3)
  ctx.fill()
  ctx.fillStyle = C.woodLight
  rr(ctx, x, y, w, 7, 3)
  ctx.fill()
  ctx.fillStyle = C.wood
  ctx.fillRect(x + 6, y + 6, 4, 5)
  ctx.fillRect(x + w - 10, y + 6, 4, 5)
  // mini cameras by upgrade level
  const n = 1 + s.camLv
  for (let i = 0; i < n; i++) {
    const cx = x + 14 + i * 24
    ctx.fillStyle = i % 2 === 0 ? '#6C7B8A' : '#8A6E5A'
    rr(ctx, cx - 8, y - 11, 16, 10, 3)
    ctx.fill()
    ctx.fillStyle = '#4E5A66'
    ell(ctx, cx, y - 6, 3.6, 3.6)
    ctx.fill()
    ctx.fillStyle = '#B9D7E0'
    ell(ctx, cx - 0.6, y - 6.8, 1.4, 1.4)
    ctx.fill()
    ctx.fillStyle = '#F2C566'
    ctx.fillRect(cx + 5, y - 11, 3, 2)
  }
  // plant + books on shelf
  ctx.fillStyle = '#E58F7C'
  rr(ctx, x + w - 34, y - 12, 11, 12, 2)
  ctx.fill()
  ctx.fillStyle = '#7DB58F'
  for (const [dx, dy, r] of [[-2, -6, 3.4], [3, -8, 3], [0, -11, 2.6]]) {
    ell(ctx, x + w - 28 + dx, y - 12 + dy, r, r * 0.9)
    ctx.fill()
  }
  ctx.fillStyle = '#8CB7D8'
  ctx.fillRect(x + w - 18, y - 9, 4, 9)
  ctx.fillStyle = '#E8B7C0'
  ctx.fillRect(x + w - 13, y - 7, 4, 7)
  if (s.branchLv >= 1) {
    // trophy for extra branch
    ctx.fillStyle = '#F3C95F'
    ctx.beginPath()
    ctx.moveTo(x + 8, y - 8)
    ctx.lineTo(x + 16, y - 8)
    ctx.lineTo(x + 14, y - 1)
    ctx.lineTo(x + 10, y - 1)
    ctx.closePath()
    ctx.fill()
  }
}

function drawClock(ctx: CanvasRenderingContext2D, t: number) {
  const cx = 264
  const cy = 92
  ctx.fillStyle = 'rgba(120,88,58,0.12)'
  ell(ctx, cx + 1.5, cy + 2, 16, 16)
  ctx.fill()
  ctx.fillStyle = '#FFF8EA'
  ell(ctx, cx, cy, 15, 15)
  ctx.fill()
  ctx.strokeStyle = C.wood
  ctx.lineWidth = 2.4
  ctx.stroke()
  ctx.strokeStyle = 'rgba(140, 110, 84, 0.55)'
  ctx.lineWidth = 0.9
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11)
    ctx.lineTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13)
    ctx.stroke()
  }
  const now = new Date()
  const hA = ((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2 - Math.PI / 2
  const mA = (now.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2
  const sA = (now.getSeconds() / 60) * Math.PI * 2 - Math.PI / 2 + t * 0.0
  ctx.strokeStyle = '#6B4F3A'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.lineTo(cx + Math.cos(hA) * 7, cy + Math.sin(hA) * 7)
  ctx.moveTo(cx, cy)
  ctx.lineTo(cx + Math.cos(mA) * 10, cy + Math.sin(mA) * 10)
  ctx.stroke()
  ctx.strokeStyle = '#E4762F'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.lineTo(cx + Math.cos(sA) * 11, cy + Math.sin(sA) * 11)
  ctx.stroke()
  ctx.fillStyle = '#E4762F'
  ell(ctx, cx, cy, 1.6, 1.6)
  ctx.fill()
}

function drawHangingPlant(ctx: CanvasRenderingContext2D, t: number) {
  const x = 28
  const y = 78
  ctx.strokeStyle = '#C9A276'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x, 0)
  ctx.lineTo(x, y)
  ctx.stroke()
  ctx.fillStyle = '#D98E78'
  rr(ctx, x - 9, y, 18, 12, 4)
  ctx.fill()
  ctx.strokeStyle = '#7FAF8C'
  ctx.lineWidth = 1.4
  for (let i = 0; i < 4; i++) {
    const sway = Math.sin(t * 1.2 + i) * 2
    ctx.beginPath()
    ctx.moveTo(x - 6 + i * 4, y + 11)
    ctx.quadraticCurveTo(x - 8 + i * 5 + sway, y + 26, x - 10 + i * 6 + sway, y + 34 + (i % 2) * 6)
    ctx.stroke()
    ctx.fillStyle = '#8FC0A0'
    ell(ctx, x - 10 + i * 6 + sway, y + 34 + (i % 2) * 6, 3, 2.2)
    ctx.fill()
  }
}

function drawGarland(ctx: CanvasRenderingContext2D, t: number) {
  const cols = ['#F79BA8', '#F8D98A', '#A8D8C4', '#A9CDE8', '#D3B9E8']
  ctx.strokeStyle = 'rgba(150, 120, 90, 0.5)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, 18)
  ctx.quadraticCurveTo(W / 2, 44, W, 18)
  ctx.stroke()
  for (let i = 0; i < 13; i++) {
    const p = i / 12
    const x = p * W
    const y = 18 + Math.sin(p * Math.PI) * 24
    const glow = 0.55 + Math.sin(t * 2 + i) * 0.2
    ctx.fillStyle = cols[i % cols.length]
    ctx.globalAlpha = glow
    ell(ctx, x, y + 2, 2.6, 3.2)
    ctx.fill()
    ctx.globalAlpha = 0.16
    ell(ctx, x, y + 2, 6, 6)
    ctx.fill()
    ctx.globalAlpha = 1
  }
}

function drawRug(ctx: CanvasRenderingContext2D, g: Game) {
  const s = g.state
  const rx = 104 + s.zoneLv * 10
  const ry = 36 + s.zoneLv * 3
  const cx = 246
  const cy = 636
  ctx.fillStyle = 'rgba(120,88,58,0.07)'
  ell(ctx, cx, cy + 3, rx, ry)
  ctx.fill()
  const grad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry)
  grad.addColorStop(0, '#FBD9D4')
  grad.addColorStop(1, '#F7C9C9')
  ctx.fillStyle = grad
  ell(ctx, cx, cy, rx, ry)
  ctx.fill()
  ctx.strokeStyle = 'rgba(233, 160, 156, 0.75)'
  ctx.lineWidth = 2
  ell(ctx, cx, cy, rx - 6, ry - 5)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 1
  ell(ctx, cx, cy, rx - 13, ry - 10)
  ctx.stroke()
  // paw motifs
  ctx.fillStyle = 'rgba(255,255,255,0.42)'
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.6
    const px = cx + Math.cos(a) * (rx - 24)
    const py = cy + Math.sin(a) * (ry - 12)
    ell(ctx, px, py, 3, 2.4)
    ctx.fill()
    ell(ctx, px - 2.4, py - 2.6, 1.1, 1.1)
    ctx.fill()
    ell(ctx, px + 2.4, py - 2.6, 1.1, 1.1)
    ctx.fill()
  }
}

/* -------------------------------------------------------------- furniture */

function drawCounter(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const x = 118
  const y = 322
  const w = 124
  const h = 52
  shadow(ctx, x + w / 2, y + h + 2, w / 2 - 2, 6, 0.12)
  // front
  const grad = ctx.createLinearGradient(0, y, 0, y + h)
  grad.addColorStop(0, '#F0BE8E')
  grad.addColorStop(1, '#DFA473')
  ctx.fillStyle = grad
  rr(ctx, x, y + 8, w, h - 8, 7)
  ctx.fill()
  ctx.strokeStyle = 'rgba(150, 100, 62, 0.28)'
  ctx.lineWidth = 1.2
  ctx.stroke()
  // panels
  ctx.strokeStyle = 'rgba(150, 100, 62, 0.18)'
  for (let i = 0; i < 3; i++) {
    rr(ctx, x + 10 + i * 38, y + 18, 30, 26, 4)
    ctx.stroke()
  }
  // top surface
  ctx.fillStyle = C.woodLight
  rr(ctx, x - 3, y, w + 6, 12, 5)
  ctx.fill()
  ctx.strokeStyle = 'rgba(150, 100, 62, 0.3)'
  ctx.stroke()
  // register
  ctx.fillStyle = '#CFE0D8'
  rr(ctx, x + 8, y - 18, 34, 20, 4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(120,140,130,0.4)'
  ctx.stroke()
  ctx.fillStyle = '#5C7C74'
  rr(ctx, x + 12, y - 15, 26, 8, 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(190, 230, 220, 0.85)'
  ctx.font = font(5)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('냥냥 POS', x + 14, y - 11)
  ctx.fillStyle = '#F1EFE6'
  for (let i = 0; i < 6; i++) {
    rr(ctx, x + 11 + (i % 3) * 10, y - 4 + Math.floor(i / 3) * 5, 7, 3, 1)
    ctx.fill()
  }
  // bell
  const ring = g.cats.some((c) => c.phase === 'enter') ? Math.sin(t * 16) * 0.25 : Math.sin(t * 2) * 0.05
  ctx.save()
  ctx.translate(x + 54, y - 2)
  ctx.rotate(ring)
  ctx.fillStyle = '#F2C566'
  ctx.beginPath()
  ctx.moveTo(-6, 0)
  ctx.quadraticCurveTo(0, -12, 6, 0)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#FFF2C4'
  ell(ctx, 0, -8, 1.6, 1.6)
  ctx.fill()
  ctx.strokeStyle = '#C99B4C'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
  ctx.fillStyle = '#E0AE72'
  rr(ctx, x + 48, y + 2, 12, 3, 1.5)
  ctx.fill()
  // forms + pen cup
  ctx.fillStyle = '#FFFDF4'
  ctx.save()
  ctx.translate(x + 74, y - 3)
  ctx.rotate(-0.12)
  ctx.fillRect(0, 0, 18, 13)
  ctx.strokeStyle = 'rgba(150,150,150,0.4)'
  ctx.lineWidth = 0.6
  ctx.strokeRect(0, 0, 18, 13)
  ctx.fillStyle = 'rgba(180,180,180,0.55)'
  for (let i = 0; i < 3; i++) ctx.fillRect(2, 3 + i * 3, 13, 0.8)
  ctx.restore()
  ctx.fillStyle = '#B9CDE0'
  rr(ctx, x + 100, y - 12, 9, 12, 2)
  ctx.fill()
  ctx.strokeStyle = '#8D9AA8'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x + 103, y - 12)
  ctx.lineTo(x + 101, y - 19)
  ctx.moveTo(x + 106, y - 12)
  ctx.lineTo(x + 107, y - 18)
  ctx.stroke()
  // small plant
  ctx.fillStyle = '#E59A86'
  rr(ctx, x + 112, y - 8, 8, 8, 2)
  ctx.fill()
  ctx.fillStyle = '#83B996'
  ell(ctx, x + 116, y - 12, 4, 3.4)
  ctx.fill()
  ell(ctx, x + 113, y - 15, 2.4, 2)
  ctx.fill()
  // receipt spike
  ctx.strokeStyle = '#9A8F86'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x + 92, y)
  ctx.lineTo(x + 92, y - 14)
  ctx.stroke()
  ctx.fillStyle = '#FFFDF4'
  ell(ctx, x + 92, y - 14, 4.5, 3.5)
  ctx.fill()
}

function drawBench(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const x = 20
  const y = 424
  const w = 118
  shadow(ctx, x + w / 2, 462, w / 2, 5, 0.1)
  // legs
  ctx.fillStyle = C.woodDark
  ctx.fillRect(x + 8, 450, 5, 12)
  ctx.fillRect(x + w - 13, 450, 5, 12)
  // backrest
  ctx.fillStyle = C.wood
  rr(ctx, x + 2, y, w - 4, 10, 4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(150,100,62,0.28)'
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = C.woodLight
    rr(ctx, x + 12 + i * 26, y + 10, 6, 12, 3)
    ctx.fill()
  }
  // seat
  ctx.fillStyle = C.wood
  rr(ctx, x, y + 20, w, 12, 5)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  rr(ctx, x + 2, y + 20, w - 4, 4, 3)
  ctx.fill()
  // cushions
  const cush = [
    { x: x + 8, c: '#F7B6BF' },
    { x: x + 44, c: '#A9D6C2' },
    { x: x + 80, c: '#F6D79B' },
  ]
  for (const cu of cush) {
    ctx.fillStyle = cu.c
    rr(ctx, cu.x, y + 12, 30, 11, 5)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    rr(ctx, cu.x + 3, y + 13, 24, 3, 2)
    ctx.fill()
  }
  // sleeping cat plush on the bench
  if (g.state.decorLv >= 1) {
    const bob = Math.sin(t * 1.4) * 0.6
    ctx.save()
    ctx.translate(x + 92, y + 12 + bob)
    ctx.fillStyle = '#D9C3A8'
    ell(ctx, 0, 0, 13, 7)
    ctx.fill()
    ctx.fillStyle = '#E9D7BF'
    ell(ctx, -8, -4, 7, 6)
    ctx.fill()
    ctx.fillStyle = '#D9C3A8'
    ctx.beginPath()
    ctx.moveTo(-13, -8)
    ctx.lineTo(-11, -14)
    ctx.lineTo(-7, -9)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(-4, -8)
    ctx.lineTo(-2, -14)
    ctx.lineTo(1, -8)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#8C7055'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.arc(-11, -3, 2.2, 0.1 * Math.PI, 0.9 * Math.PI)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(-5, -3, 2.2, 0.1 * Math.PI, 0.9 * Math.PI)
    ctx.stroke()
    ctx.fillStyle = 'rgba(240,150,150,0.5)'
    ell(ctx, -12.5, -0.6, 1.6, 1)
    ctx.fill()
    ctx.restore()
    // Zzz
    ctx.fillStyle = 'rgba(140,110,84,0.55)'
    ctx.font = font(6.5, 800)
    const zz = (t * 0.6) % 1
    ctx.globalAlpha = 1 - zz
    ctx.fillText('z', x + 104 + zz * 6, y - 6 - zz * 10)
    ctx.globalAlpha = 1
  }
  // home sign above bench
  if (g.state.decorLv >= 2) {
    ctx.fillStyle = '#FFF7E8'
    rr(ctx, x + 26, y - 18, 66, 14, 4)
    ctx.fill()
    ctx.strokeStyle = 'rgba(150,100,62,0.35)'
    ctx.stroke()
    ctx.fillStyle = '#B07A50'
    ctx.font = font(7)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('대기석 · 기다리냥', x + 59, y - 11)
  }
}

function drawDesk(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const x = 176
  const y = 442
  const w = 116
  shadow(ctx, x + w / 2, 478, w / 2, 5, 0.1)
  // legs
  ctx.fillStyle = C.woodDark
  ctx.fillRect(x + 6, 464, 5, 14)
  ctx.fillRect(x + w - 11, 464, 5, 14)
  // top
  ctx.fillStyle = C.woodLight
  rr(ctx, x, y, w, 10, 4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(150,100,62,0.28)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#E7B586'
  rr(ctx, x + 2, y + 10, w - 4, 12, 3)
  ctx.fill()
  // monitor
  const mx = x + 34
  const my = y - 32
  ctx.fillStyle = 'rgba(120,88,58,0.12)'
  rr(ctx, mx + 2, my + 2, 52, 34, 5)
  ctx.fill()
  ctx.fillStyle = '#4F5661'
  rr(ctx, mx - 2, my - 2, 54, 34, 5)
  ctx.fill()
  const gl = ctx.createLinearGradient(mx, my, mx + 48, my + 28)
  gl.addColorStop(0, '#DDF0F6')
  gl.addColorStop(1, '#BFDDE8')
  ctx.fillStyle = gl
  rr(ctx, mx + 2, my + 2, 46, 26, 3)
  ctx.fill()
  // cat photo on screen
  ctx.save()
  ctx.beginPath()
  rr(ctx, mx + 2, my + 2, 46, 26, 3)
  ctx.clip()
  ctx.fillStyle = '#F7E6D2'
  ctx.fillRect(mx + 2, my + 2, 46, 26)
  ctx.save()
  ctx.translate(mx + 24, my + 27)
  drawCat(ctx, { sp: SPECIES[g.state.branchLv % SPECIES.length], s: 0.5, t, facing: 1, pose: 'sit', blink: 0 })
  ctx.restore()
  const sweep = ((t * 0.35) % 1) * 46
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.fillRect(mx + 2 + sweep * 0.0, my + 2, 2, 26)
  ctx.restore()
  // monitor stand
  ctx.fillStyle = '#5E6772'
  ctx.fillRect(mx + 20, my + 32, 8, 6)
  ctx.fillStyle = '#6E7885'
  rr(ctx, mx + 12, my + 37, 24, 3, 1.5)
  ctx.fill()
  // keyboard
  ctx.fillStyle = '#EFE9DD'
  rr(ctx, x + 60, y + 2, 34, 9, 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(150,150,150,0.4)'
  for (let i = 0; i < 8; i++) ctx.fillRect(x + 63 + i * 4, y + 4, 2.6, 4)
  // mouse
  ctx.fillStyle = '#E3DCD0'
  ell(ctx, x + 100, y + 6, 4, 3)
  ctx.fill()
  // coffee
  ctx.fillStyle = '#FFFDF6'
  rr(ctx, x + 6, y - 9, 10, 11, 2)
  ctx.fill()
  ctx.strokeStyle = '#D8C7AE'
  ctx.stroke()
  ctx.fillStyle = '#A9743F'
  ell(ctx, x + 11, y - 6, 3.6, 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(180,160,140,0.6)'
  ctx.lineWidth = 1
  for (let i = 0; i < 2; i++) {
    const ph = (t * 0.7 + i * 0.5) % 1
    ctx.globalAlpha = 0.5 - ph * 0.4
    ctx.beginPath()
    ctx.moveTo(x + 9 + i * 4, y - 12 - ph * 6)
    ctx.quadraticCurveTo(x + 11 + i * 4, y - 16 - ph * 6, x + 9 + i * 4, y - 19 - ph * 6)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  // pen cup
  ctx.fillStyle = '#C9B6A0'
  rr(ctx, x + 100, y - 10, 8, 10, 2)
  ctx.fill()
  ctx.strokeStyle = '#8FA8C4'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(x + 102, y - 10)
  ctx.lineTo(x + 101, y - 18)
  ctx.moveTo(x + 106, y - 10)
  ctx.lineTo(x + 108, y - 17)
  ctx.stroke()
  // sticky notes
  ctx.fillStyle = '#F8E39B'
  ctx.save()
  ctx.translate(x + 78, y - 12)
  ctx.rotate(-0.1)
  ctx.fillRect(0, 0, 11, 10)
  ctx.restore()
  // lamp
  ctx.strokeStyle = '#B79C7E'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(x + w - 14, y)
  ctx.lineTo(x + w - 14, y - 26)
  ctx.quadraticCurveTo(x + w - 14, y - 32, x + w - 22, y - 32)
  ctx.stroke()
  ctx.fillStyle = '#F6D79B'
  ctx.beginPath()
  ctx.moveTo(x + w - 30, y - 34)
  ctx.lineTo(x + w - 14, y - 34)
  ctx.lineTo(x + w - 18, y - 24)
  ctx.lineTo(x + w - 26, y - 24)
  ctx.closePath()
  ctx.fill()
}

function drawPrinter(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const x = 288
  const y = 560
  const w = 78
  shadow(ctx, x + w / 2, 562, w / 2, 5, 0.1)
  // table
  ctx.fillStyle = C.woodDark
  ctx.fillRect(x + 6, 552, 5, 12)
  ctx.fillRect(x + w - 11, 552, 5, 12)
  ctx.fillStyle = C.wood
  rr(ctx, x, y + 22, w, 10, 3)
  ctx.fill()
  // printer body
  ctx.fillStyle = '#E7E2D8'
  rr(ctx, x + 8, y, 54, 26, 4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(130,120,105,0.4)'
  ctx.stroke()
  ctx.fillStyle = '#CFC8BB'
  rr(ctx, x + 12, y + 4, 46, 8, 2)
  ctx.fill()
  ctx.fillStyle = '#8FB9A4'
  rr(ctx, x + 12, y + 16, 12, 4, 2)
  ctx.fill()
  ctx.fillStyle = '#E58E8E'
  ell(ctx, x + 52, y + 18, 2, 2)
  ctx.fill()
  // photo coming out with animation
  const out = (Math.sin(t * 0.9) * 0.5 + 0.5)
  ctx.fillStyle = '#FFFDF6'
  ctx.save()
  ctx.translate(x + 30, y + 8)
  ctx.rotate(-0.02)
  ctx.fillRect(-10, -2, 20, 12 * out + 4)
  ctx.strokeStyle = 'rgba(150,150,150,0.3)'
  ctx.lineWidth = 0.6
  ctx.strokeRect(-10, -2, 20, 12 * out + 4)
  ctx.fillStyle = '#E8C9A8'
  ctx.fillRect(-7, 1, 14, 8 * out + 1)
  ctx.restore()
  // paper stack on table
  ctx.fillStyle = '#FFFDF6'
  rr(ctx, x + 62, y + 16, 14, 8, 2)
  ctx.fill()

  // 인화기에서 사진이 톡 튀어나오는 순간 — 방금 인화한 손님이 있을 때만
  const printing = g.cats.find((c) => c.phase === 'print')
  if (printing) {
    const p = Math.max(0, Math.min(1, 1 - printing.wait / 0.75))
    // 0.6 지점에서 살짝 바운스하는 스프링
    const bounce = p < 0.6 ? p / 0.6 : 1 + Math.sin((p - 0.6) * Math.PI * 3.4) * 0.16 * (1 - p)
    ctx.save()
    ctx.translate(x + 30, y + 6 - 12 * bounce)
    ctx.rotate(-0.06 + bounce * 0.14)
    // 작은 사진 한 장 — 백지 위에 얼굴과 색 띠
    ctx.fillStyle = 'rgba(120, 88, 58, 0.12)'
    rr(ctx, -8.4, 0.6, 18, 22, 1.6)
    ctx.fill()
    ctx.fillStyle = '#FFFDF6'
    rr(ctx, -9, 0, 18, 22, 1.6)
    ctx.fill()
    ctx.strokeStyle = 'rgba(150, 150, 150, 0.35)'
    ctx.lineWidth = 0.6
    ctx.stroke()
    ctx.fillStyle = printing.sp.fur
    ell(ctx, -0.4, 8.4, 4.6, 4.2)
    ctx.fill()
    ctx.fillStyle = printing.sp.furDark
    ell(ctx, -0.4, 12.8, 5.4, 2.8)
    ctx.fill()
    ctx.fillStyle = '#E8C9A8'
    ctx.fillRect(-6.6, 17.4, 12.4, 2.4)
    ctx.restore()
    // 톡! 하고 튀는 방사형 반짝임 + 작은 먼지
    const popA = Math.max(0, 1 - Math.abs(p - 0.62) * 3.4)
    if (popA > 0.02) {
      ctx.save()
      ctx.globalAlpha = popA
      ctx.strokeStyle = '#F7D06B'
      ctx.lineWidth = 1.1
      ctx.lineCap = 'round'
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.42
        const r0 = 11 + popA * 3
        const r1 = r0 + 4 + popA * 3
        ctx.beginPath()
        ctx.moveTo(x + 30 + Math.cos(a) * r0 * 0.7, y + 2 + Math.sin(a) * r0 * 0.5)
        ctx.lineTo(x + 30 + Math.cos(a) * r1 * 0.7, y + 2 + Math.sin(a) * r1 * 0.5)
        ctx.stroke()
      }
      star(ctx, x + 42, y - 4, 3.4 * popA + 1.2, '#FFF3C6', p * 3)
      ctx.restore()
    }
  }
}

function drawCameraRig(ctx: CanvasRenderingContext2D, g: Game) {
  const s = g.state
  const x = 250
  // tripod
  ctx.strokeStyle = '#7E7268'
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(x, 322)
  ctx.lineTo(x - 12, 352)
  ctx.moveTo(x, 322)
  ctx.lineTo(x + 12, 352)
  ctx.moveTo(x, 322)
  ctx.lineTo(x + 1, 353)
  ctx.stroke()
  ctx.fillStyle = '#5F564E'
  ell(ctx, x, 322, 3, 1.8)
  ctx.fill()
  // camera body grows with level
  const big = 0.75 + s.camLv * 0.16
  const bw = 22 * big
  const bh = 14 * big
  const cy = 300 - (s.camLv >= 2 ? 6 : 0)
  ctx.fillStyle = '#4C4A52'
  rr(ctx, x - bw / 2, cy - bh / 2, bw, bh, 3)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.lineWidth = 1
  ctx.stroke()
  // lens
  ctx.fillStyle = '#3A3840'
  rr(ctx, x + bw / 2 - 1, cy - 3.6 * big, (7 + s.camLv * 2.2) * big, 7.2 * big, 2)
  ctx.fill()
  ctx.fillStyle = '#7FB4C4'
  ell(ctx, x + bw / 2 + (5 + s.camLv * 2.2) * big, cy, 2.4 * big, 2.4 * big)
  ctx.fill()
  // viewfinder bump
  ctx.fillStyle = '#5C5A62'
  rr(ctx, x - bw / 2 + 3, cy - bh / 2 - 3, 7 * big, 3, 1)
  ctx.fill()
  // top light
  ctx.fillStyle = '#F2C073'
  rr(ctx, x - 3, cy - bh / 2 - 5, 6, 3, 1)
  ctx.fill()
  // cable
  ctx.strokeStyle = '#8C7E72'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(x - bw / 2, cy + 2)
  ctx.quadraticCurveTo(x - bw / 2 - 10, cy + 14, x - bw / 2 - 4, 336)
  ctx.stroke()
  // shutter flash
  if (g.shotBeat > 0.2) {
    star(ctx, x + bw / 2 + 10, cy, 5 + g.shotBeat * 4, 'rgba(255, 248, 210, 0.9)', g.time * 3)
  }
  // extra gear for higher tiers
  if (s.camLv >= 1) {
    // second lens on a small stand
    ctx.fillStyle = '#5A5A64'
    rr(ctx, x - 26, 336, 10, 14, 3)
    ctx.fill()
    ctx.fillStyle = '#7FB4C4'
    ell(ctx, x - 21, 338, 3, 2.4)
    ctx.fill()
  }
  if (s.camLv >= 3) {
    // vintage medium format on the shelf of the tripod + light meter
    ctx.strokeStyle = '#9C8E7E'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(x + 22, 330)
    ctx.lineTo(x + 26, 352)
    ctx.stroke()
    ctx.fillStyle = '#6E5B4A'
    rr(ctx, x + 16, 322, 12, 9, 2)
    ctx.fill()
  }
}

function drawStool(ctx: CanvasRenderingContext2D, g: Game) {
  const x = SEAT.x
  const y = SEAT.y + 6
  const seated = g.cats.some((c) => c.phase === 'sit')
  shadow(ctx, x, y + 20, 20, 5, 0.12)
  // legs
  ctx.strokeStyle = C.woodDark
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.moveTo(x - 9, y + 2)
  ctx.lineTo(x - 13, y + 22)
  ctx.moveTo(x + 9, y + 2)
  ctx.lineTo(x + 13, y + 22)
  ctx.moveTo(x, y + 4)
  ctx.lineTo(x, y + 22)
  ctx.stroke()
  // seat
  ctx.fillStyle = '#F3B9C0'
  ell(ctx, x, y, 18, 7)
  ctx.fill()
  ctx.strokeStyle = '#DB98A2'
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.4)'
  ell(ctx, x - 4, y - 2, 8, 2.6)
  ctx.fill()
  // little step
  if (g.state.zoneLv >= 1) {
    ctx.fillStyle = '#EFD3B4'
    rr(ctx, x + 22, y + 8, 18, 8, 3)
    ctx.fill()
  }

  // 촬영대 강조: 손님이 앉으면 실선 링이 은은하게 숨쉬고, 비었으면 점선 가이드
  ctx.save()
  ctx.globalAlpha = seated ? 0.42 + Math.sin(g.time * 2.6) * 0.16 : 0.26
  ctx.strokeStyle = seated ? '#F0805F' : 'rgba(190, 140, 100, 0.85)'
  ctx.lineWidth = seated ? 2 : 1.4
  if (!seated) ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.ellipse(x, y + 3, 23, 9, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  // 셔터 예열 게이지 — 손님이 없을 때 탭하면 차오른다
  if (!seated && g.warm > 0.02) {
    const r = 26
    const a0 = -Math.PI * 0.75
    ctx.save()
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(150, 120, 95, 0.2)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(x, y + 1, r, a0, a0 + Math.PI * 1.5)
    ctx.stroke()
    ctx.strokeStyle = g.warm >= 1 ? '#E4762F' : '#F0A05F'
    ctx.beginPath()
    ctx.arc(x, y + 1, r, a0, a0 + Math.PI * 1.5 * g.warm)
    ctx.stroke()
    ctx.restore()
  }

  // 아직 첫 세 장 전이라면 촬영대에 부드러운 유도 후광
  if (g.state.photos < 3) {
    ctx.save()
    ctx.globalAlpha = 0.14 + Math.sin(g.time * 2.1) * 0.06
    const halo = ctx.createRadialGradient(x, y - 8, 4, x, y - 8, 62)
    halo.addColorStop(0, 'rgba(255, 214, 170, 0.95)')
    halo.addColorStop(1, 'rgba(255, 214, 170, 0)')
    ctx.fillStyle = halo
    ctx.beginPath()
    ctx.ellipse(x, y - 8, 62, 48, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const s = g.state
  const x0 = 228
  const x1 = 350
  const top = 112
  const bottom = 339
  // paper rolls stacked in the corner
  if (s.zoneLv >= 1) {
    const rolls = ['#FBD3DE', '#CFE9DC', '#D6DEF6']
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#EAD9C2'
      rr(ctx, 356 - i * 2, 300 + i * 9, 4, 46, 2)
      ctx.fill()
      ctx.fillStyle = rolls[i]
      rr(ctx, 352 - i * 2, 300 + i * 9, 10, 46, 5)
      ctx.fill()
    }
  }
  // hanging rod
  ctx.fillStyle = C.woodDark
  rr(ctx, x0 - 6, top - 6, x1 - x0 + 12, 6, 3)
  ctx.fill()
  ctx.fillStyle = '#E8C083'
  ell(ctx, x0 - 7, top - 3, 3.6, 3.6)
  ctx.fill()
  ell(ctx, x1 + 7, top - 3, 3.6, 3.6)
  ctx.fill()
  // cloth
  const grad = ctx.createLinearGradient(x0, top, x0, bottom)
  if (s.shopOwned.backdrop) {
    grad.addColorStop(0, '#FFE2D0')
    grad.addColorStop(0.55, '#FFD6E2')
    grad.addColorStop(1, '#E7D8F4')
  } else if (s.zoneLv === 2) {
    grad.addColorStop(0, '#E7DCF6')
    grad.addColorStop(1, '#D9C9EE')
  } else if (s.zoneLv === 1) {
    grad.addColorStop(0, '#D9EFE3')
    grad.addColorStop(1, '#C2E3D3')
  } else {
    grad.addColorStop(0, '#FFE6D2')
    grad.addColorStop(1, '#FBD3BC')
  }
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.moveTo(x0, top)
  ctx.lineTo(x1, top)
  ctx.lineTo(x1, bottom - 8)
  ctx.quadraticCurveTo(x1 - 20, bottom + 6, (x0 + x1) / 2, bottom - 2)
  ctx.quadraticCurveTo(x0 + 20, bottom - 8, x0, bottom - 6)
  ctx.closePath()
  ctx.fill()
  // folds
  ctx.save()
  ctx.globalAlpha = 0.18
  for (let i = 0; i < 6; i++) {
    const fx = x0 + 10 + i * 19 + Math.sin(t * 0.6 + i) * 1.2
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#8C6A58'
    ctx.beginPath()
    ctx.moveTo(fx, top + 2)
    ctx.lineTo(fx + 7, top + 2)
    ctx.lineTo(fx + 9, bottom - 6)
    ctx.lineTo(fx + 2, bottom - 6)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  // pattern
  ctx.save()
  ctx.globalAlpha = 0.35
  for (let i = 0; i < 9; i++) {
    const px = x0 + 16 + (i % 4) * 29
    const py = top + 28 + Math.floor(i / 4) * 44
    if (s.shopOwned.backdrop) star(ctx, px, py, 3.4, '#FFFFFF', i * 0.4)
    else heart(ctx, px, py, 5, '#FFFFFF', 0)
  }
  ctx.restore()
  // backdrop label
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  rr(ctx, x0 + 10, top + 10, 44, 12, 4)
  ctx.fill()
  ctx.fillStyle = '#B07A50'
  ctx.font = font(6.5, 800)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(s.zoneLv === 0 ? '여권 부스' : s.zoneLv === 1 ? '증명실' : '프로필실', x0 + 32, top + 16)
}

function drawLights(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const s = g.state
  // sunbeam always (window light through the door side)
  ctx.save()
  ctx.globalAlpha = 0.16
  const sun = ctx.createLinearGradient(60, 160, 240, 420)
  sun.addColorStop(0, '#FFF3C4')
  sun.addColorStop(1, 'rgba(255,243,196,0)')
  ctx.fillStyle = sun
  ctx.beginPath()
  ctx.moveTo(70, 250)
  ctx.lineTo(120, 250)
  ctx.lineTo(260, 470)
  ctx.lineTo(190, 470)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  if (s.lightLv >= 1) {
    // ring light on its stand
    const x = 358
    const cy = 236
    ctx.strokeStyle = '#8B8178'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x, cy + 18)
    ctx.lineTo(x, 350)
    ctx.stroke()
    ctx.strokeStyle = '#A79C90'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(x, 350)
    ctx.lineTo(x - 10, 362)
    ctx.moveTo(x, 350)
    ctx.lineTo(x + 10, 362)
    ctx.stroke()
    const pulse = 0.5 + Math.sin(t * 2) * 0.12
    const glow = ctx.createRadialGradient(x, cy, 4, x, cy, 34)
    glow.addColorStop(0, `rgba(255, 245, 210, ${0.55 * pulse + 0.25})`)
    glow.addColorStop(1, 'rgba(255,245,210,0)')
    ctx.fillStyle = glow
    ell(ctx, x, cy, 34, 34)
    ctx.fill()
    ctx.strokeStyle = '#F4E4C6'
    ctx.lineWidth = 6
    ell(ctx, x, cy, 15, 15)
    ctx.stroke()
    ctx.strokeStyle = '#FFF8E0'
    ctx.lineWidth = 2
    ell(ctx, x, cy, 15, 15)
    ctx.stroke()
    ctx.fillStyle = '#6E625A'
    rr(ctx, x - 3, cy + 14, 6, 5, 2)
    ctx.fill()
  }
  if (s.lightLv >= 2) {
    // softbox on a ceiling boom, angled at the seat
    const x = 262
    const y = 232
    ctx.strokeStyle = '#8B8178'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x + 2, y - 10)
    ctx.lineTo(x + 34, y - 62)
    ctx.lineTo(x + 76, y - 70)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x + 32, y - 60)
    ctx.lineTo(x + 22, y - 72)
    ctx.stroke()
    ctx.save()
    ctx.translate(x + 6, y - 6)
    ctx.rotate(0.34)
    ctx.fillStyle = '#F3F0E8'
    rr(ctx, -16, -14, 32, 30, 5)
    ctx.fill()
    ctx.strokeStyle = '#CFC8BB'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.fillStyle = `rgba(255, 250, 230, ${0.6 + Math.sin(t * 1.6) * 0.08})`
    rr(ctx, -12, -10, 24, 22, 3)
    ctx.fill()
    ctx.restore()
    // light beam
    ctx.save()
    ctx.globalAlpha = 0.10
    ctx.fillStyle = '#FFF6D2'
    ctx.beginPath()
    ctx.moveTo(x + 12, y + 8)
    ctx.lineTo(SEAT.x - 16, SEAT.y - 30)
    ctx.lineTo(SEAT.x + 16, SEAT.y + 2)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    // second small softbox right
    const x2 = 374
    ctx.strokeStyle = '#8B8178'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(x2, 300)
    ctx.lineTo(x2, 358)
    ctx.stroke()
    ctx.fillStyle = '#F3F0E8'
    rr(ctx, x2 - 9, 282, 18, 20, 3)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,250,230,0.75)'
    rr(ctx, x2 - 6, 285, 12, 14, 2)
    ctx.fill()
  }
}

function drawZoneProps(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const s = g.state
  if (s.zoneLv >= 1) {
    // A-frame sign next to the photo zone
    ctx.save()
    ctx.translate(178, 386)
    ctx.fillStyle = '#EAD6BC'
    ctx.beginPath()
    ctx.moveTo(-11, 0)
    ctx.lineTo(11, 0)
    ctx.lineTo(8, -26)
    ctx.lineTo(-8, -26)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#FFF9EC'
    rr(ctx, -7, -23, 14, 12, 2)
    ctx.fill()
    ctx.fillStyle = '#B07A50'
    ctx.font = font(5.6, 800)
    ctx.textAlign = 'center'
    ctx.fillText('증명사진', 0, -17)
    ctx.fillText('3,000원', 0, -11)
    ctx.restore()
  }
  if (s.zoneLv >= 2) {
    // armchair corner
    const x = 348
    const y = 386
    shadow(ctx, x, y + 2, 24, 5, 0.1)
    ctx.fillStyle = '#C7B7E0'
    rr(ctx, x - 22, y - 26, 44, 26, 9)
    ctx.fill()
    ctx.fillStyle = '#DACDEE'
    rr(ctx, x - 18, y - 22, 36, 16, 7)
    ctx.fill()
    ctx.fillStyle = '#B7A5D4'
    rr(ctx, x - 22, y - 12, 8, 16, 4)
    ctx.fill()
    rr(ctx, x + 14, y - 12, 8, 16, 4)
    ctx.fill()
    // balloon bunch
    const by = 264 + Math.sin(t * 1.2) * 4
    ctx.strokeStyle = 'rgba(150,130,110,0.7)'
    ctx.lineWidth = 0.9
    for (let i = 0; i < 3; i++) {
      const bx = 176 + i * 9
      const byy = by - i * 12
      ctx.beginPath()
      ctx.moveTo(bx, byy)
      ctx.quadraticCurveTo(bx + 2, byy + 26, 190, 300)
      ctx.stroke()
      ctx.fillStyle = ['#F7A6B0', '#F8D98A', '#A8D8C4'][i]
      ell(ctx, bx, byy, 7.5, 9)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.5)'
      ell(ctx, bx - 2.4, byy - 3, 2, 2.8)
      ctx.fill()
    }
  }
}

function drawCabinet(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const x = 22
  const y = 552
  const w = 118
  shadow(ctx, x + w / 2, y + 50, w / 2 - 2, 5, 0.1)
  // body
  const grad = ctx.createLinearGradient(0, y, 0, y + 48)
  grad.addColorStop(0, '#F0BE8E')
  grad.addColorStop(1, '#DFA473')
  ctx.fillStyle = grad
  rr(ctx, x, y, w, 48, 6)
  ctx.fill()
  ctx.strokeStyle = 'rgba(150, 100, 62, 0.3)'
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.fillStyle = C.woodLight
  rr(ctx, x - 2, y - 4, w + 4, 9, 4)
  ctx.fill()
  // drawers
  for (let i = 0; i < 2; i++) {
    ctx.strokeStyle = 'rgba(150, 100, 62, 0.2)'
    rr(ctx, x + 9 + i * 54, y + 14, 46, 26, 4)
    ctx.stroke()
    ctx.fillStyle = '#E7B37F'
    ell(ctx, x + 32 + i * 54, y + 27, 3.4, 3.4)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.4)'
    ell(ctx, x + 31 + i * 54, y + 26, 1.4, 1.4)
    ctx.fill()
  }
  // albums on top
  const cols = ['#F7B6BF', '#A9D6C2', '#F6CFA0']
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = cols[i]
    rr(ctx, x + 8 + i * 3, y - 14 - i * 6, 30, 8, 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(150,120,95,0.28)'
    ctx.lineWidth = 0.7
    ctx.stroke()
  }
  ctx.fillStyle = '#B07A50'
  ctx.font = font(5.4, 800)
  ctx.textAlign = 'center'
  ctx.fillText('앨범', x + 23, y - 2)
  // little plant + camera on top
  ctx.fillStyle = '#E59A86'
  rr(ctx, x + 62, y - 14, 12, 12, 3)
  ctx.fill()
  ctx.fillStyle = '#86BC98'
  for (const [dx, dy, r] of [[-2, -6, 4], [3, -8, 3.4], [0, -12, 2.8]]) {
    ell(ctx, x + 68 + dx, y - 14 + dy, r, r * 0.85)
    ctx.fill()
  }
  ctx.fillStyle = '#5F6672'
  rr(ctx, x + 84, y - 12, 18, 12, 3)
  ctx.fill()
  ctx.fillStyle = '#4A5058'
  ell(ctx, x + 93, y - 6, 4, 4)
  ctx.fill()
  ctx.fillStyle = '#8FC6D6'
  ell(ctx, x + 92, y - 7, 1.6, 1.6)
  ctx.fill()
  // awards ribbon
  if (g.state.zoneLv >= 2) {
    ctx.fillStyle = '#F6CFA0'
    ctx.beginPath()
    ctx.moveTo(x + 108, y - 8)
    ctx.lineTo(x + 112, y - 20)
    ctx.lineTo(x + 116, y - 8)
    ctx.closePath()
    ctx.fill()
  }
  void t
}

function drawPlants(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  // big monstera bottom left
  const bx = 42
  const by = 744
  shadow(ctx, bx + 10, by + 4, 26, 6, 0.12)
  ctx.fillStyle = '#D98E78'
  ctx.beginPath()
  ctx.moveTo(bx - 8, by - 18)
  ctx.lineTo(bx + 26, by - 18)
  ctx.lineTo(bx + 21, by + 4)
  ctx.lineTo(bx - 3, by + 4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(bx - 6, by - 16, 30, 3)
  ctx.strokeStyle = '#7FA98A'
  ctx.lineWidth = 2
  const sway = Math.sin(t * 1.2) * 2
  for (let i = 0; i < 5; i++) {
    const a = -1.9 + i * 0.42
    const len = 30 + (i % 2) * 10
    const ex = bx + 9 + Math.cos(a) * len + sway
    const ey = by - 20 + Math.sin(a) * len
    ctx.beginPath()
    ctx.moveTo(bx + 9, by - 18)
    ctx.quadraticCurveTo(bx + 9 + Math.cos(a) * 14, by - 30, ex, ey)
    ctx.stroke()
    ctx.fillStyle = i % 2 === 0 ? '#7FB894' : '#96C9A8'
    ell(ctx, ex, ey, 8, 6, a * 0.6)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.28)'
    ell(ctx, ex - 1.5, ey - 1.5, 3.4, 2)
    ctx.fill()
  }
  // small potted plant right bottom
  if (g.state.decorLv >= 1) {
    const px = 372
    const py = 716
    ctx.fillStyle = '#E7B48C'
    rr(ctx, px - 9, py - 12, 18, 13, 3)
    ctx.fill()
    ctx.fillStyle = '#8BBE9A'
    for (const [dx, dy, r] of [[-4, -10, 5], [4, -12, 4.4], [0, -17, 4]]) {
      ell(ctx, px + dx, py + dy, r, r * 0.85)
      ctx.fill()
    }
  }
  // floor clutter handled in drawForeground
}

function drawForeground(ctx: CanvasRenderingContext2D, g: Game, yMax: number) {
  if (yMax < 700) return
  const base = 728
  const t = g.time

  // round play mat in the foreground corner
  ctx.fillStyle = 'rgba(120,88,58,0.07)'
  ell(ctx, 150, base - 24, 118, 8)
  ctx.fill()
  ctx.fillStyle = '#E7F1E6'
  ell(ctx, 150, base - 32, 116, 34)
  ctx.fill()
  ctx.strokeStyle = 'rgba(160, 196, 172, 0.55)'
  ctx.lineWidth = 1.6
  ell(ctx, 150, base - 32, 108, 29)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    ell(ctx, 150 + Math.cos(a) * 88, base - 32 + Math.sin(a) * 21, 2.6, 2)
    ctx.fill()
  }

  // cat bed with a napping regular
  const bx = 88
  const by = base - 56
  ctx.fillStyle = 'rgba(120,88,58,0.09)'
  ell(ctx, bx, by + 10, 40, 9)
  ctx.fill()
  ctx.fillStyle = '#F3C3C9'
  ell(ctx, bx, by, 38, 17)
  ctx.fill()
  ctx.fillStyle = '#FBE3E4'
  ell(ctx, bx, by - 2, 31, 12)
  ctx.fill()
  ctx.strokeStyle = 'rgba(214, 150, 156, 0.6)'
  ctx.lineWidth = 1.2
  ctx.stroke()
  const breath = Math.sin(t * 1.4) * 0.6
  ctx.save()
  ctx.translate(bx - 1, by + 1 + breath)
  ctx.scale(0.62, 0.62)
  ctx.fillStyle = '#F2C58F'
  ell(ctx, 0, -6, 26, 12)
  ctx.fill()
  ctx.fillStyle = '#F6D7B4'
  ell(ctx, -18, -12, 10, 9)
  ctx.fill()
  ctx.fillStyle = '#F2C58F'
  ctx.beginPath()
  ctx.moveTo(-25, -18)
  ctx.lineTo(-23, -27)
  ctx.lineTo(-17, -20)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-13, -19)
  ctx.lineTo(-9, -27)
  ctx.lineTo(-6, -19)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#8C7055'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.arc(-22, -9, 3.4, 0.1 * Math.PI, 0.9 * Math.PI)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(-14, -9, 3.4, 0.1 * Math.PI, 0.9 * Math.PI)
  ctx.stroke()
  ctx.fillStyle = 'rgba(240,150,150,0.5)'
  ell(ctx, -24, -5, 2.6, 1.6)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = 'rgba(140,110,84,0.5)'
  ctx.font = font(8, 800)
  const zz = (t * 0.5) % 1
  ctx.globalAlpha = 1 - zz
  ctx.fillText('z', bx + 14 + zz * 8, by - 22 - zz * 12)
  ctx.globalAlpha = 1

  // food bowls
  const fx = 190
  const fy = base - 30
  ctx.fillStyle = 'rgba(120,88,58,0.08)'
  ell(ctx, fx + 10, fy + 8, 34, 6)
  ctx.fill()
  for (const [dx, col] of [[-12, '#A8D8C4'], [12, '#F6D79B']] as [number, string][]) {
    ctx.fillStyle = col
    ell(ctx, fx + dx, fy, 14, 7)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ell(ctx, fx + dx, fy - 0.5, 11, 4.6)
    ctx.fill()
    ctx.fillStyle = '#B98757'
    for (let i = 0; i < 5; i++) {
      ell(ctx, fx + dx - 6 + (i % 3) * 5, fy - 0.5 + Math.floor(i / 3) * 3, 1.4, 1.1)
      ctx.fill()
    }
  }
  ctx.fillStyle = '#FFFDF6'
  rr(ctx, fx - 2, fy + 8, 22, 9, 3)
  ctx.fill()
  ctx.fillStyle = '#B07A50'
  ctx.font = font(5.5, 800)
  ctx.textAlign = 'center'
  ctx.fillText('밥 시간', fx + 9, fy + 14.5)

  // yarn ball + toy mouse
  ctx.strokeStyle = 'rgba(240, 140, 160, 0.75)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(268, base - 34)
  ctx.bezierCurveTo(292, base - 42, 300, base - 22, 322, base - 30)
  ctx.stroke()
  ctx.fillStyle = '#F49CB0'
  ell(ctx, 266, base - 34, 10, 9.4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 1
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.arc(266, base - 34, 10, i * 0.9, i * 0.9 + 1.6)
    ctx.stroke()
  }
  ctx.fillStyle = '#B9C6D4'
  ell(ctx, 352, base - 12, 11, 6)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(342, base - 14)
  ctx.lineTo(332, base - 20)
  ctx.lineTo(334, base - 9)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#9AA7B4'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(362, base - 13)
  ctx.quadraticCurveTo(372, base - 16, 376, base - 8)
  ctx.stroke()
  ctx.fillStyle = '#5E6B78'
  ell(ctx, 348, base - 13, 1.6, 1.6)
  ctx.fill()

}

/* ------------------------------------------------------------------ staff */

function drawStaffActor(ctx: CanvasRenderingContext2D, g: Game, role: 'recep' | 'shooter' | 'retouch' | 'print' | 'golden', x: number, y: number, s: number, facing: 1 | -1) {
  const t = g.time
  ctx.save()
  ctx.translate(x, y)
  const bob = Math.sin(t * 2.4 + x * 0.1) * 0.8
  ctx.translate(0, bob)
  drawCat(ctx, {
    sp: SPECIES[0],
    s,
    t,
    facing,
    pose: 'sit',
    blink: Math.max(0, Math.sin(t * 1.7 + x) > 0.985 ? 1 : 0),
    role,
  })
  // arms doing the job
  ctx.scale(facing * s, s)
  ctx.strokeStyle = '#E9B98F'
  ctx.lineWidth = 2.6
  ctx.lineCap = 'round'
  const flap = Math.sin(t * 6 + x) * 2
  if (role === 'retouch') {
    ctx.beginPath()
    ctx.moveTo(8, -22)
    ctx.quadraticCurveTo(16, -20 + flap, 18, -16)
    ctx.stroke()
    ctx.fillStyle = '#F7E6D2'
    ell(ctx, 18, -16, 2.2, 2.2)
    ctx.fill()
  }
  if (role === 'print') {
    const slide = Math.sin(t * 2.2) * 3
    ctx.strokeStyle = '#FFFDF6'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(9, -22)
    ctx.lineTo(16 + slide, -28)
    ctx.stroke()
  }
  if (role === 'recep') {
    ctx.beginPath()
    ctx.moveTo(9, -20)
    ctx.quadraticCurveTo(15, -26 + flap, 13, -30)
    ctx.stroke()
  }
  if (role === 'shooter') {
    ctx.beginPath()
    ctx.moveTo(8, -24)
    ctx.lineTo(16, -30)
    ctx.stroke()
    ctx.fillStyle = '#4C4A52'
    rr(ctx, 13, -35, 10, 7, 2)
    ctx.fill()
    ctx.fillStyle = '#7FB4C4'
    ell(ctx, 24, -31.5, 2, 2)
    ctx.fill()
  }
  void g
  ctx.restore()
}

/* ------------------------------------------------------------- decorations */

function drawAmbientCats(ctx: CanvasRenderingContext2D, g: Game) {
  const t = g.time
  const s = g.state
  // a regular napping on the waiting bench once the studio is decorated
  if (s.decorLv >= 1) {
    ctx.save()
    ctx.translate(58, 438)
    drawCat(ctx, {
      sp: SPECIES[1], s: 0.52, t: t * 0.8 + 2, facing: 1, pose: 'sit',
      blink: Math.sin(t * 1.3 + 1) > 0.96 ? 1 : 0,
    })
    ctx.restore()
    ctx.fillStyle = 'rgba(140,110,84,0.45)'
    ctx.font = font(6, 800)
    const zz = (t * 0.45 + 0.3) % 1
    ctx.globalAlpha = 1 - zz
    ctx.fillText('z', 70 + zz * 5, 412 - zz * 9)
    ctx.globalAlpha = 1
  }
  // a VIP guest lounging in the profile-room armchair
  if (s.zoneLv >= 2) {
    ctx.save()
    ctx.translate(348, 382)
    drawCat(ctx, {
      sp: SPECIES[10], s: 0.5, t: t + 0.5, facing: -1, pose: 'sit',
      blink: Math.sin(t * 1.1) > 0.95 ? 1 : 0,
    })
    ctx.restore()
  }
}

function drawPhotoPolaroids(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  // polaroids clipped on a line above the retouch desk
  const x0 = 296
  const y0 = 400
  ctx.strokeStyle = 'rgba(150,130,110,0.55)'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(x0 - 8, y0)
  ctx.quadraticCurveTo(x0 + 34, y0 + 8, x0 + 82, y0 - 2)
  ctx.stroke()
  const colors = ['#F7B6BF', '#A9D6C2', '#F6D79B']
  for (let i = 0; i < 3; i++) {
    const px = x0 + i * 28
    const py = y0 + 3 + Math.sin(i * 1.2) * 3
    const sway = Math.sin(t * 1.1 + i) * 0.05
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(sway)
    ctx.fillStyle = '#FFFDF6'
    rr(ctx, 0, 0, 20, 24, 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(160,150,140,0.35)'
    ctx.lineWidth = 0.6
    ctx.stroke()
    ctx.fillStyle = colors[i]
    ctx.fillRect(2.5, 2.5, 15, 14)
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ell(ctx, 10, 9, 3.4, 3)
    ctx.fill()
    ctx.fillStyle = '#8C7A66'
    ctx.fillRect(4, 19, 12, 1.4)
    ctx.fillStyle = '#E8B7C0'
    ctx.fillRect(4, 21.4, 7, 1.2)
    ctx.restore()
  }
}

/* ------------------------------------------------------------------ render */

interface DepthItem { y: number; draw: () => void }

export interface SceneView {
  /** 화면 1px당 논리 좌표 배율 */
  scale: number
  /** 논리 좌표 0이 놓이는 화면 x (좌우 레터박스) */
  ox: number
  /** 논리 좌표 0이 놓이는 화면 y (렌더러는 위쪽 정렬이라 항상 0) */
  oy: number
  /** 이 화면에서 보이는 논리 세로 끝 */
  yMax: number
}

/** 화면 크기 → 스튜디오 변환. render()와 탭 판정이 반드시 이 함수 하나만 쓴다. */
export function sceneView(w: number, h: number): SceneView {
  const scale = Math.max(w / W, h / VIEW_H)
  return { scale, ox: (w - W * scale) / 2, oy: 0, yMax: h / scale }
}

/**
 * 캔버스 안의 화면 좌표(좌상단 기준 px)를 스튜디오 논리 좌표로 되돌린다.
 * render()의 setTransform과 1:1로 맞물리므로 스파클·셔터 예열·클릭 판정이 탭한 자리에 그대로 찍힌다.
 */
export function toScenePoint(px: number, py: number, w: number, h: number) {
  const { scale, ox, oy, yMax } = sceneView(w, h)
  const x = (px - ox) / scale
  const y = (py - oy) / scale
  return {
    x: Math.max(0, Math.min(W, x)),
    y: Math.max(0, Math.min(yMax, y)),
  }
}

export function render(ctx: CanvasRenderingContext2D, g: Game, w: number, h: number) {
  // w/h are device pixels; logical studio space is W x VIEW_H and may extend
  const { scale, ox, oy, yMax } = sceneView(w, h)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#FFF2DF'
  ctx.fillRect(0, 0, w, h)
  ctx.setTransform(scale, 0, 0, scale, ox, oy)

  const t = g.time
  const s = g.state

  drawWall(ctx, g)
  drawFloor(ctx, g, yMax)
  drawBackdrop(ctx, g, t)
  drawFrames(ctx, g)
  drawShelf(ctx, g)
  drawSignboard(ctx, g, t)
  drawClock(ctx, t)
  drawHangingPlant(ctx, t)
  if (s.decorLv >= 2) drawGarland(ctx, t)
  // 12월 겨울 장식: 벽면 미니 리스 + (꾸미기 1단계 이상) 문 옆 미니 트리
  drawWinterDecor(ctx, { t, decorLv: s.decorLv })
  drawDoor(ctx, g, t)

  drawLights(ctx, g, t)
  drawRug(ctx, g)

  const items: DepthItem[] = []

  if (s.staff.recep) {
    items.push({ y: 334, draw: () => drawStaffActor(ctx, g, 'recep', 182, 334, 0.82, -1) })
  }
  items.push({ y: 374, draw: () => drawCounter(ctx, g, t) })
  items.push({ y: 452, draw: () => drawBench(ctx, g, t) })
  if (s.decorLv >= 1) items.push({ y: 440, draw: () => drawAmbientCats(ctx, g) })
  items.push({ y: 478, draw: () => drawDesk(ctx, g, t) })
  if (s.staff.retouch) {
    items.push({ y: 490, draw: () => drawStaffActor(ctx, g, 'retouch', 286, 490, 0.74, 1) })
  }
  items.push({ y: 612, draw: () => drawPrinter(ctx, g, t) })
  items.push({ y: 600, draw: () => drawCabinet(ctx, g, t) })
  if (s.staff.print) {
    items.push({ y: 612, draw: () => drawStaffActor(ctx, g, 'print', 270, 612, 0.8, 1) })
  }
  items.push({ y: 352, draw: () => drawCameraRig(ctx, g) })
  if (s.staff.shooter) {
    items.push({ y: 358, draw: () => drawStaffActor(ctx, g, 'shooter', 244, 358, 0.82, 1) })
  }
  items.push({ y: 350, draw: () => drawStool(ctx, g) })
  items.push({ y: 386, draw: () => drawZoneProps(ctx, g, t) })
  items.push({ y: 604, draw: () => drawPlants(ctx, g, t) })
  items.push({ y: 404, draw: () => drawPhotoPolaroids(ctx, g, t) })

  // cats, depth sorted by y
  for (const cat of g.cats) {
    if (cat.phase === 'gone') continue
    items.push({ y: cat.y, draw: () => drawCustomer(ctx, g, cat) })
  }
  if (g.golden) {
    const gold = g.golden
    items.push({ y: gold.y, draw: () => drawStaffActor(ctx, g, 'golden', gold.x, gold.y, 0.6, gold.dir) })
  }

  items.sort((a, b) => a.y - b.y)
  for (const it of items) it.draw()

  // bubbles above everything in the room
  for (const cat of g.cats) {
    if (cat.bubble) drawBubble(ctx, cat.bubble.text, cat.x, cat.y - 58 * cat.scale - 6, cat.scale)
  }
  if (!s.tutorial?.welcome) {
    // welcome hint floats near the open floor
    drawHint(ctx, t)
  }

  drawForeground(ctx, g, yMax)

  // 12월 눈송이 — 가구·손님을 가리지 않도록 아주 옅은 앞 레이어
  drawSnowfall(ctx, { t, height: yMax })

  drawParticles(ctx, g)
  drawFloats(ctx, g)

  // fever tint
  if (g.feverGlow > 0.01) {
    ctx.save()
    ctx.globalAlpha = g.feverGlow * 0.16
    const fg = ctx.createRadialGradient(200, 330, 60, 200, 330, 320)
    fg.addColorStop(0, 'rgba(255, 255, 255, 0)')
    fg.addColorStop(1, 'rgba(255, 120, 160, 0.9)')
    ctx.fillStyle = fg
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }

  // camera flash
  if (g.flash > 0.01) {
    ctx.save()
    ctx.globalAlpha = Math.min(1, g.flash) * 0.8
    ctx.fillStyle = '#FFFDF0'
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
}

function drawCustomer(ctx: CanvasRenderingContext2D, g: Game, cat: Cat) {
  const walking = !!(cat.path && cat.path.length > 0)
  const pose = cat.phase === 'sit' ? 'photo' : walking ? 'walk' : 'stand'
  ctx.save()
  ctx.translate(cat.x, cat.y)
  drawCat(ctx, {
    sp: cat.sp,
    s: cat.scale,
    t: cat.walkT,
    facing: cat.facing,
    pose,
    blink: cat.blink,
    happy: cat.happy > 0,
    accessory: cat.accessory,
  })
  if (cat.phase === 'sit') {
    // soft spotlight on the photo stool
    ctx.save()
    const glow = ctx.createRadialGradient(0, -18, 4, 0, -18, 60)
    glow.addColorStop(0, 'rgba(255, 248, 220, 0.30)')
    glow.addColorStop(1, 'rgba(255, 248, 220, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.ellipse(0, -18, 60, 46, 0, 0, Math.PI * 2)
    ctx.fill()
    if (!g.state.staff.shooter && cat.patience > 2.5) {
      const bob = Math.sin(g.time * 3) * 2.4
      ctx.translate(0, -74 * cat.scale + bob)
      ctx.fillStyle = 'rgba(240, 128, 95, 0.92)'
      ctx.beginPath()
      ctx.arc(0, 0, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#FFF8EA'
      ctx.fillRect(-4.4, -2.6, 8.8, 5.4)
      ctx.beginPath()
      ctx.arc(0, 0.2, 2, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(240,128,95,0.92)'
      ctx.fill()
      ctx.fillStyle = '#FFF8EA'
      ctx.fillRect(1.4, -4.2, 2.6, 1.6)
    }
    ctx.restore()
  }

  // happy hearts around head when photographed — 하트 팡팡 + 볼 발그레
  if (cat.happy > 0 || cat.photoFlash > 0) {
    const k = cat.scale
    const fade = Math.min(1, Math.max(cat.happy / 1.8, cat.photoFlash))
    const a = 1 - Math.min(1, cat.happy / 1.8)
    ctx.save()
    ctx.globalAlpha = 1 - a
    heart(ctx, -16 * k, -62 * k, 6, '#F5818F', -0.3)
    heart(ctx, 15 * k, -66 * k, 4.5, '#F7A6B0', 0.4)
    // 세 번째·네 번째 하트는 말풍선 아래 양 옆에서 통통 뛰어오른다
    const wob = Math.sin(g.time * 7.5) * 1.6
    heart(ctx, -19 * k + wob, -50 * k - a * 6, 4.4, '#F7A6B0', 0.7)
    heart(ctx, 18 * k - wob, -54 * k - a * 8, 3.8, '#FBC3CB', -0.5)
    ctx.restore()

    // 양 볼이 분홍으로 물드는 '발그레' — 촬영 직후 잠깐
    if (fade > 0.06) {
      ctx.save()
      ctx.globalAlpha = 0.55 * fade
      ctx.fillStyle = '#F79BA8'
      ell(ctx, -8.6 * k, -30 * k, 3.6 * k, 2.3 * k)
      ctx.fill()
      ell(ctx, 8.6 * k, -30 * k, 3.6 * k, 2.3 * k)
      ctx.fill()
      ctx.restore()
    }

    // 얼굴 바깥으로 톡 하고 퍼지는 반짝 링
    if (cat.photoFlash > 0.15) {
      ctx.save()
      ctx.globalAlpha = 0.6 * cat.photoFlash
      ctx.strokeStyle = '#FFF6D8'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(0, -34 * k, (22 + (1 - cat.photoFlash) * 16) * k, (20 + (1 - cat.photoFlash) * 14) * k, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.restore()
}

/**
 * 말풍선 — 대사 30자까지 테두리 밖으로 넘치지 않게 두 줄까지 접어 그린다.
 * 폭은 최대 168px(390 화면 기준 좌우 여유 4px씩), 높이는 줄 수에 따라 늘어난다.
 */
const BUBBLE_MAX_W = 168
const BUBBLE_FONT = 8.6
const BUBBLE_LINE_H = 12
const BUBBLE_PAD_X = 7
const BUBBLE_PAD_Y = 3
const BUBBLE_MAX_LINES = 2

/** 공백 단위로 접고, 공백 없는 긴 어절은 글자 단위로 끊는다 */
function wrapBubble(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = []
  let cur = ''
  const breakWord = (word: string) => {
    let rest = word
    while (ctx.measureText(rest).width > maxW && rest.length > 1) {
      let i = rest.length - 1
      while (i > 1 && ctx.measureText(rest.slice(0, i)).width > maxW) i -= 1
      lines.push(rest.slice(0, i))
      rest = rest.slice(i)
    }
    return rest
  }
  for (const word of text.split(' ')) {
    const trial = cur ? cur + ' ' + word : word
    if (ctx.measureText(trial).width <= maxW) {
      cur = trial
      continue
    }
    if (cur) {
      lines.push(cur)
      cur = ''
    }
    cur = breakWord(word)
  }
  if (cur) lines.push(cur)
  if (!lines.length) lines.push('')
  if (lines.length > BUBBLE_MAX_LINES) {
    const kept = lines.slice(0, BUBBLE_MAX_LINES)
    let last = kept[BUBBLE_MAX_LINES - 1]
    while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1)
    kept[BUBBLE_MAX_LINES - 1] = last + '…'
    return kept
  }
  return lines
}

/**
 * 말풍선이 차지할 상자 — 그리기와 검사가 같은 계산을 쓴다.
 * (오프스크린에 그려 보는 검사는 scripts/ui-fix-check.mjs)
 */
export interface BubbleLayout {
  lines: string[]
  w: number
  h: number
  bx: number
  by: number
}

let measureCtx: CanvasRenderingContext2D | null = null

/** 줄바꿈·상자 크기만 계산한다(그리지 않음) */
export function bubbleLayout(text: string, x: number, y: number, ctx?: CanvasRenderingContext2D): BubbleLayout {
  let c = ctx
  if (!c) {
    if (!measureCtx && typeof document !== 'undefined') {
      measureCtx = document.createElement('canvas').getContext('2d')
    }
    c = measureCtx || undefined
  }
  if (!c) return { lines: [text], w: BUBBLE_MAX_W, h: BUBBLE_LINE_H + BUBBLE_PAD_Y * 2, bx: 4, by: 30 }
  c.font = font(BUBBLE_FONT, 700)
  const lines = wrapBubble(c, text, BUBBLE_MAX_W - BUBBLE_PAD_X * 2)
  const textW = lines.reduce((m, l) => Math.max(m, c!.measureText(l).width), 0)
  const w = Math.min(BUBBLE_MAX_W, Math.ceil(textW) + BUBBLE_PAD_X * 2)
  const h = lines.length * BUBBLE_LINE_H + BUBBLE_PAD_Y * 2
  const bx = Math.max(4, Math.min(W - w - 4, x - w / 2))
  const by = Math.max(30, y - h)
  return { lines, w, h, bx, by }
}

/** 말풍선 한 개를 그린다 — 검사(scripts/ui-fix-check.mjs)가 같은 함수로 오프스크린에 그려 본다 */
export function drawBubble(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, sc = 1) {
  ctx.font = font(BUBBLE_FONT, 700)
  const { lines, w, h, bx, by } = bubbleLayout(text, x, y, ctx)
  ctx.save()
  ctx.globalAlpha = 0.97
  ctx.fillStyle = '#FFFDF4'
  ctx.strokeStyle = 'rgba(150, 112, 80, 0.35)'
  ctx.lineWidth = 1
  rr(ctx, bx, by, w, h, 8)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(Math.max(bx + 10, Math.min(bx + w - 10, x - 4)), by + h)
  ctx.lineTo(Math.max(bx + 6, Math.min(bx + w - 14, x - 1)), by + h + 5)
  ctx.lineTo(Math.max(bx + 12, Math.min(bx + w - 8, x + 4)), by + h)
  ctx.closePath()
  ctx.fillStyle = '#FFFDF4'
  ctx.fill()
  ctx.fillStyle = '#6B4F3A'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((line, i) => {
    ctx.fillText(line, bx + w / 2, by + BUBBLE_PAD_Y + BUBBLE_LINE_H * i + BUBBLE_LINE_H / 2 + 0.5)
  })
  ctx.restore()
  void sc
}

function drawHint(ctx: CanvasRenderingContext2D, t: number) {
  const y = 492 + Math.sin(t * 2) * 3
  ctx.save()
  ctx.globalAlpha = 0.9
  ctx.fillStyle = 'rgba(90, 70, 55, 0.5)'
  rr(ctx, 132, y, 126, 22, 11)
  ctx.fill()
  ctx.fillStyle = '#FFF8E8'
  ctx.font = font(9, 800)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('화면을 톡! 찰칵찰칵', 195, y + 11.5)
  ctx.restore()
}

function drawParticles(ctx: CanvasRenderingContext2D, g: Game) {
  for (const p of g.particles) {
    const a = 1 - p.life / p.max
    ctx.save()
    ctx.globalAlpha = Math.max(0, a)
    if (p.kind === 'heart') heart(ctx, p.x, p.y, p.size * 1.7, p.color, p.rot)
    else if (p.kind === 'star') star(ctx, p.x, p.y, p.size * 1.5, p.color, p.rot)
    else if (p.kind === 'coin') coin(ctx, p.x, p.y, p.size * 1.2)
    else if (p.kind === 'confetti') {
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 2)
    } else {
      star(ctx, p.x, p.y, p.size, p.color, p.rot)
    }
    ctx.restore()
  }
  void g
}

function drawFloats(ctx: CanvasRenderingContext2D, g: Game) {
  for (const f of g.floats) {
    const a = 1 - f.life / f.max
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, a * 1.6))
    ctx.font = font(f.size, 800)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 2.6
    ctx.strokeStyle = 'rgba(255, 253, 244, 0.9)'
    ctx.strokeText(f.text, f.x, f.y)
    ctx.fillStyle = f.color
    ctx.fillText(f.text, f.x, f.y)
    ctx.restore()
  }
  void queueSlot
}
