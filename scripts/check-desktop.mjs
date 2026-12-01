// PC(1280×800)·태블릿(820×1180) 검증 — 백지 버그 회귀 방지 포함
// 사용: node scripts/check-desktop.mjs [url] [screenshotPrefix]
import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const prefix = process.argv[3] || '/workspace/tmp/desktop'
const results = []
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra })

const browser = await chromium.launch()

async function run(tag, viewport, { shot } = {}) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    locale: 'ko-KR',
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()))

  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2200)

  const box = await page.evaluate(() => {
    const app = document.querySelector('.app')
    const root = document.getElementById('root')
    const cv = document.querySelector('canvas.scene')
    const a = app.getBoundingClientRect()
    const r = root.getBoundingClientRect()
    const c = cv.getBoundingClientRect()
    return {
      app: { x: Math.round(a.x), y: Math.round(a.y), w: Math.round(a.width), h: Math.round(a.height) },
      root: { w: Math.round(r.width), h: Math.round(r.height) },
      canvas: { w: Math.round(c.width), h: Math.round(c.height) },
    }
  })

  ok(`[${tag}] the phone frame has a real width (no blank screen)`, box.app.w >= 380 && box.app.w <= 440, JSON.stringify(box.app))
  ok(`[${tag}] the frame is tall and fully on screen`, box.app.h > 600 && box.app.y >= 0 && box.app.y + box.app.h <= viewport.height + 1, JSON.stringify(box.app))
  ok(`[${tag}] the frame is horizontally centred`, Math.abs(box.app.x + box.app.w / 2 - viewport.width / 2) <= 6, `centre=${box.app.x + box.app.w / 2}`)
  ok(`[${tag}] #root spans the whole viewport`, box.root.w >= viewport.width - 1, JSON.stringify(box.root))

  const paint = await page.evaluate(() => {
    const cv = document.querySelector('canvas.scene')
    const ctx = cv.getContext('2d')
    const { data, width, height } = ctx.getImageData(0, 0, cv.width, cv.height)
    const corner = [data[0], data[1], data[2]]
    let diff = 0
    let total = 0
    const colors = new Set()
    for (let i = 0; i < data.length; i += 4 * 31) {
      total++
      colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
      if (Math.abs(data[i] - corner[0]) + Math.abs(data[i + 1] - corner[1]) + Math.abs(data[i + 2] - corner[2]) > 24) diff++
    }
    return { colors: colors.size, ratio: diff / total, w: cv.width, h: cv.height, width, height }
  })
  ok(`[${tag}] the canvas actually paints the studio`, paint.colors > 60 && paint.ratio > 0.3, JSON.stringify({ colors: paint.colors, ratio: paint.ratio.toFixed(2) }))
  ok(`[${tag}] the scene canvas fills the frame`, paint.w === box.canvas.w && paint.w > 0, `${paint.w}x${paint.h}`)

  const state0 = await page.evaluate(() => ({ cats: window.__catStudio.cats.length, coins: window.__catStudio.state.coins }))
  ok(`[${tag}] customers are in the studio`, state0.cats >= 1, 'cats=' + state0.cats)
  ok(`[${tag}] the onboarding badge is visible on desktop`, await page.locator('[data-testid="onboarding-badge"]').isVisible())

  // 촬영대 좌표를 실제 캔버스 배치로 환산해 클릭 (scene.ts 렌더러와 같은 390×900 공식)
  const clickPoint = await page.evaluate(() => {
    const cv = document.querySelector('canvas.scene')
    const r = cv.getBoundingClientRect()
    const scale = Math.max(r.width / 390, r.height / 900)
    const ox = (r.width - 390 * scale) / 2
    const oy = 0 // 렌더러는 위쪽 정렬(oy = 0)
    return { x: r.left + ox + 303 * scale, y: r.top + oy + 326 * scale, scale, ox }
  })
  let photos0 = await page.evaluate(() => window.__catStudio.state.photos)
  for (let i = 0; i < 3; i++) {
    await page.mouse.click(clickPoint.x, clickPoint.y)
    await page.waitForTimeout(450)
  }
  await page.waitForTimeout(1200)
  const afterClick = await page.evaluate(() => ({ coins: window.__catStudio.state.coins, photos: window.__catStudio.state.photos }))
  ok(`[${tag}] clicking the studio earns coins on desktop`, afterClick.coins > state0.coins, `${state0.coins} -> ${afterClick.coins}`)
  ok(`[${tag}] clicking takes photos on desktop`, afterClick.photos > photos0, `photos ${photos0} -> ${afterClick.photos}`)

  // 탭 좌표 정확도: 렌더러 변환(390×900)으로 계산한 화면 좌표를 누르면 게임에는 같은 논리 좌표가 들어와야 한다
  const taps = await page.evaluate(async () => {
    const g = window.__catStudio
    const cv = document.querySelector('canvas.scene')
    const r = cv.getBoundingClientRect()
    const seen = []
    const orig = g.tapScene.bind(g)
    g.tapScene = (x, y) => { seen.push([x, y]); orig(x, y) }
    const scale = Math.max(r.width / 390, r.height / 900)
    const ox = (r.width - 390 * scale) / 2
    const targets = [[303, 326], [60, 500], [120, 650]]
    for (const [lx, ly] of targets) {
      const sx = r.left + ox + lx * scale
      const sy = r.top + ly * scale
      cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: sx, clientY: sy, bubbles: true, pointerType: 'mouse' }))
    }
    g.tapScene = orig
    return { seen, targets }
  })
  const tapErr = Math.max(...taps.seen.map((p, i) => Math.hypot(p[0] - taps.targets[i][0], p[1] - taps.targets[i][1])))
  ok(`[${tag}] tap coordinates match the renderer transform (390×900)`, taps.seen.length === 3 && Math.max(...taps.seen.map((p, i) => Math.abs(p[0] - taps.targets[i][0]))) <= 1 && Math.max(...taps.seen.map((p, i) => Math.abs(p[1] - taps.targets[i][1]))) <= 1, `maxErr=${tapErr.toFixed(2)} seen=${JSON.stringify(taps.seen.map((p) => p.map((v) => Math.round(v * 10) / 10)))}`)

  // 도크 5개 탭이 모두 열리고 닫히는지
  const panels = ['dex', 'staff', 'up', 'shop', 'branch']
  let opened = 0
  for (const key of panels) {
    await page.getByTestId(`dock-${key}`).click()
    await page.waitForTimeout(320)
    const visible = await page.locator('.sheet').isVisible().catch(() => false)
    if (visible) opened++
    const h2 = visible ? (await page.locator('.sheet-head h2').innerText()) : ''
    ok(`[${tag}] the ${key} panel opens`, visible && h2.length > 0, h2)
    await page.locator('.sheet-head button').click()
    await page.waitForTimeout(260)
  }
  ok(`[${tag}] all five dock panels open`, opened === panels.length, 'opened=' + opened)

  const layout = await page.evaluate(() => {
    const dock = document.querySelector('.dock').getBoundingClientRect()
    const hud = document.querySelector('.hud').getBoundingClientRect()
    return { dockBottom: Math.round(dock.bottom), dockTop: Math.round(dock.top), hudHeight: Math.round(hud.height), h: innerHeight }
  })
  ok(`[${tag}] the dock sits inside the frame`, layout.dockBottom <= layout.h + 1 && layout.dockTop > layout.h / 2, JSON.stringify(layout))
  ok(`[${tag}] no page scrolling on desktop`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1))
  ok(`[${tag}] no runtime errors`, errors.length === 0, errors.join(' | '))

  if (shot) {
    await page.waitForTimeout(2500)
    await page.screenshot({ path: shot })
    results.push({ name: `[${tag}] screenshot ${shot}`, pass: true, extra: '' })
  }
  await ctx.close()
}

await run('desktop 1280x800', { width: 1280, height: 800 }, { shot: `${prefix}.png` })
await run('tablet 820x1180', { width: 820, height: 1180 }, {})

await browser.close()
const passed = results.filter((r) => r.pass).length
console.log(JSON.stringify({ url, passed, total: results.length, results }, null, 2))
if (passed !== results.length) process.exit(2)
