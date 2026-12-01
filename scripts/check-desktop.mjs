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

  // 45~75초 간격 이벤트(퀴즈·긴급 손님)가 검사 도중 화면을 가리지 않게 잠시 멈춘다.
  // 이벤트 자체는 scripts/events-check.mjs 가 전수 검사한다.
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      const w = window
      if (w.__catStudio && w.__catStudio.events) {
        w.__catStudio.events.update = () => {}
        clearInterval(timer)
      }
    }, 30)
  })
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

  // 탭 좌표 정확도: 렌더러가 실제로 쓴 변환(ctx.setTransform)과 탭 판정(toScenePoint)이 1:1 인지.
  // 기대 좌표를 검사 스크립트가 따로 계산하지 않고 캔버스 ctx 에 남은 실제 변환을 읽어 쓰므로,
  // 화면 기준(W×VIEW_H)이 바뀌어도 검사가 헛되이 어긋나지 않고 변환 자체의 불일치만 잡아낸다.
  const taps = await page.evaluate(async () => {
    const g = window.__catStudio
    const cv = document.querySelector('canvas.scene')
    const r = cv.getBoundingClientRect()
    const m = cv.getContext('2d').getTransform() // render() 가 매 프레임 setTransform(scale,0,0,scale,ox,oy)
    const scale = Math.max(r.width / 390, r.height / 900)
    const contract = { scale, ox: (r.width - 390 * scale) / 2, oy: 0 }
    const seen = []
    const orig = g.tapScene.bind(g)
    g.tapScene = (x, y) => { seen.push([x, y]); orig(x, y) }
    const targets = [[303, 326], [60, 500], [120, 650]]
    for (const [lx, ly] of targets) {
      const sx = r.left + m.e + lx * m.a
      const sy = r.top + m.f + ly * m.d
      cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: sx, clientY: sy, bubbles: true, pointerType: 'mouse' }))
    }
    g.tapScene = orig
    return { seen, targets, tf: { a: m.a, d: m.d, e: m.e, f: m.f }, contract, rect: { w: r.width, h: r.height } }
  })
  const tfDrift = Math.max(
    Math.abs(taps.tf.a - taps.contract.scale),
    Math.abs(taps.tf.d - taps.contract.scale),
    Math.abs(taps.tf.e - taps.contract.ox),
    Math.abs(taps.tf.f - taps.contract.oy),
  )
  ok(
    `[${tag}] the renderer transform matches the 390×900 contract`,
    tfDrift <= 0.5,
    `scale=${taps.tf.a.toFixed(3)} ox=${taps.tf.e.toFixed(1)} oy=${taps.tf.f.toFixed(1)} · contract scale=${taps.contract.scale.toFixed(3)} ox=${taps.contract.ox.toFixed(1)} (canvas ${taps.rect.w}x${taps.rect.h})`,
  )
  const tapErr = Math.max(...taps.seen.map((p, i) => Math.hypot(p[0] - taps.targets[i][0], p[1] - taps.targets[i][1])))
  ok(`[${tag}] tap coordinates match the renderer transform`, taps.seen.length === 3 && Math.max(...taps.seen.map((p, i) => Math.abs(p[0] - taps.targets[i][0]))) <= 1 && Math.max(...taps.seen.map((p, i) => Math.abs(p[1] - taps.targets[i][1]))) <= 1, `maxErr=${tapErr.toFixed(2)} seen=${JSON.stringify(taps.seen.map((p) => p.map((v) => Math.round(v * 10) / 10)))}`)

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

  // 4단계 — 여권 가이드 유입 카드가 PC·태블릿 폭에서도 시트 안에 들어오는지
  await page.getByTestId('dock-branch').click()
  await page.waitForTimeout(340)
  const modelFit = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="model-card"]')
    const link = document.querySelector('[data-testid="funnel-branch"]')
    const body = document.querySelector('.sheet-body')
    if (!card || !link || !body) return null
    const c = card.getBoundingClientRect(), l = link.getBoundingClientRect(), b = body.getBoundingClientRect()
    return {
      inside: c.left >= b.left - 1 && c.right <= b.right + 1,
      linkInside: l.left >= c.left - 1 && l.right <= c.right + 1,
      overflow: document.querySelector('.sheet').scrollWidth > Math.ceil(b.width) + 1,
      href: link.getAttribute('href'),
      target: link.getAttribute('target'),
    }
  })
  ok(`[${tag}] the studio model card fits the sheet`, !!modelFit && modelFit.inside && modelFit.linkInside && !modelFit.overflow, JSON.stringify(modelFit))
  ok(`[${tag}] the model card link opens the guide in a new tab`,
    !!modelFit && modelFit.href === 'https://yeonhwa-photo-guide.vercel.app/?utm_source=cat_game&utm_medium=branch' && modelFit.target === '_blank',
    modelFit ? modelFit.href : '')
  await page.screenshot({ path: `${prefix}-funnel-branch-${tag.split(' ')[0]}.png` })
  await page.locator('.sheet-head button').click()
  await page.waitForTimeout(240)

  // 오늘의 미션 알약·시트와 콤보 배지 — 모바일과 같은 UI가 PC·태블릿에서도 뜨는지
  ok(`[${tag}] the mission pill is visible`, await page.getByTestId('mission-pill').isVisible())
  await page.getByTestId('mission-pill').click()
  await page.waitForTimeout(340)
  ok(`[${tag}] the mission sheet lists three missions`, (await page.locator('[data-testid="mission-card"]').count()) === 3)
  await page.screenshot({ path: `${prefix}-missions-${tag.split(' ')[0]}.png` })
  await page.locator('.mission-sheet .sheet-head button').click()
  await page.waitForTimeout(280)
  await page.evaluate(() => { window.__catStudio.combo = 0 })
  for (let i = 0; i < 5; i++) {
    await page.mouse.click(clickPoint.x, clickPoint.y)
    await page.waitForTimeout(160)
  }
  await page.waitForTimeout(120)
  const comboText = (await page.getByTestId('combo-badge').innerText().catch(() => '')).replace(/\s+/g, ' ')
  ok(`[${tag}] five quick clicks raise the combo badge`, /5\s*COMBO/.test(comboText), comboText)

  // 추가 작업 D — 폴라로이드 사진첩이 PC·태블릿에서도 두 열로 들어오는지
  await page.getByTestId('dock-dex').click()
  await page.waitForTimeout(340)
  await page.getByTestId('tab-album').click()
  await page.waitForTimeout(420)
  const album = await page.evaluate(() => {
    const grid = document.querySelector('.album-grid')
    const empty = document.querySelector('.album-empty')
    const body = document.querySelector('.sheet-body')
    const cards = [...document.querySelectorAll('.pol-card')].map((el) => el.getBoundingClientRect())
    const b = body.getBoundingClientRect()
    const cols = new Set(cards.map((r) => Math.round(r.left)))
    return {
      open: !!document.querySelector('.album-tabs'),
      title: (document.querySelector('.sheet-head h2') || {}).textContent || '',
      emptyShown: !!empty,
      cards: cards.length,
      cols: cols.size,
      overflow: cards.some((r) => r.right > b.right + 1 || r.left < b.left - 1),
      canvasHasPixels: cards.length ? (() => {
        const c = document.querySelectorAll('.pol-canvas')[0]
        const ctx = c.getContext('2d')
        const d = ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height * 0.4), 1, 1).data
        return d[3] > 0
      })() : true,
    }
  })
  ok(`[${tag}] the polaroid album opens next to the dex`, album.open && album.title.includes('폴라로이드'), album.title.trim())
  ok(`[${tag}] album cards stay inside the sheet`, !album.overflow, `${album.cards}장 · ${album.cards ? album.cols + '열' : '빈 사진첩'}`)
  ok(`[${tag}] polaroid cards are actually drawn`, album.canvasHasPixels, `cards=${album.cards} empty=${album.emptyShown}`)
  await page.screenshot({ path: `${prefix}-album-${tag.split(' ')[0]}.png` })
  await page.locator('.sheet-head button').click()
  await page.waitForTimeout(240)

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
