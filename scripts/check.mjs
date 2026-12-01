import { chromium } from 'playwright'

const url = process.argv[2]
const prefix = process.argv[3] || '/workspace/tmp/check'
const live = process.argv[4] === 'live'

const results = []
const errors = []
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra })

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ko-KR',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Mobile Safari/537.36',
})
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()))

const st = () => page.evaluate(() => {
  const g = window.__catStudio
  const s = g.state
  return {
    coins: s.coins, photos: s.photos, camLv: s.camLv, lightLv: s.lightLv, zoneLv: s.zoneLv, decorLv: s.decorLv,
    staff: s.staff, dex: Object.keys(s.dex), shop: s.shop, shopOwned: s.shopOwned, muted: s.muted, fever: g.isFever,
    cats: g.cats.length, spawns: s.spawned, branchLv: s.branchLv, feverReady: s.feverReady,
    warm: g.warm, earlyBonus: g.earlyBonus, offline: g.offlineReport,
  }
})
const closeSheet = async () => {
  if (await page.locator('.sheet').count()) {
    await page.locator('.sheet-head button').click()
    await page.waitForTimeout(280)
  }
}
const tap = async (n = 10, gap = 60) => {
  for (let i = 0; i < n; i++) {
    await page.mouse.click(196, 430)
    await page.waitForTimeout(gap)
  }
  await page.waitForTimeout(250)
}
const earn = async (target, maxLoops = 14) => {
  let loops = 0
  while ((await st()).coins < target && loops < maxLoops) {
    await closeSheet()
    await tap(14)
    loops++
  }
}

await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)

const s0 = await st()
ok('loads with the studio scene', await page.locator('canvas.scene').isVisible())
ok('cats are already inside', s0.cats >= 1, 'cats=' + s0.cats)
ok('a fresh save starts at 0 coins', live ? true : s0.coins === 0, 'coins=' + s0.coins)
ok('the onboarding badge points at the photo stool', await page.locator('[data-testid="onboarding-badge"]').isVisible())
ok('the early price boost is advertised in the HUD', /초반/.test(await page.getByTestId('rate-line').innerText()), await page.getByTestId('rate-line').innerText())

// ---- tap the photo zone ---------------------------------------------------
await tap(12)
await page.waitForTimeout(2200)
await tap(12)
const s1 = await st()
ok('tapping earns coins', s1.coins > 0, `${s0.coins} -> ${s1.coins}`)
ok('tapping takes photos of seated cats', s1.photos >= 1, 'photos=' + s1.photos)
ok('the dex records the first customer', s1.dex.length >= 1, s1.dex.join(','))
ok('first photos get the early price boost', s1.earlyBonus === 1.4, 'earlyBonus=' + s1.earlyBonus + ' photos=' + s1.photos)

// ---- 탭 좌표 정확도 (scene.ts 렌더러 390×900 변환과 1:1) -----------------
// 화면 좌표를 렌더러 공식으로 계산해 누르면, 게임에는 같은 논리 좌표가 들어와야 한다.
const coord = await page.evaluate(() => {
  const g = window.__catStudio
  const cv = document.querySelector('canvas.scene')
  const r = cv.getBoundingClientRect()
  const scale = Math.max(r.width / 390, r.height / 900)
  const ox = (r.width - 390 * scale) / 2
  const toScreen = (x, y) => ({ x: r.left + ox + x * scale, y: r.top + y * scale })
  const push = (p) => cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: p.x, clientY: p.y, bubbles: true, pointerType: 'touch' }))
  const seen = []
  const orig = g.tapScene.bind(g)
  g.tapScene = (x, y) => { seen.push([x, y]); orig(x, y) }
  const targets = [[303, 326], [60, 500], [196, 430], [200, 700]]
  for (const [lx, ly] of targets) push(toScreen(lx, ly))
  g.tapScene = orig
  // 스파클이 탭한 자리에 찍히는지 — 같은 프레임 안에서 읽어 흘러간 거리 없음
  g.particles = []
  const seatScreen = toScreen(303, 326)
  push(seatScreen)
  const sparkle = g.particles.filter((p) => p.kind === 'sparkle').map((p) => [p.x, p.y])
  return { scale, ox, rect: { left: r.left, top: r.top, w: r.width, h: r.height }, seen, targets, sparkle, seatScreen }
})
const errX = Math.max(...coord.seen.map((p, i) => Math.abs(p[0] - coord.targets[i][0])))
const errY = Math.max(...coord.seen.map((p, i) => Math.abs(p[1] - coord.targets[i][1])))
ok('screen taps map onto the renderer\'s logical coordinates', coord.seen.length === 4 && errX <= 1 && errY <= 1, `maxErr=${errX.toFixed(2)},${errY.toFixed(2)} scale=${coord.scale.toFixed(3)} ox=${coord.ox.toFixed(1)}`)
ok('the sparkle burst lands on the tapped point', coord.sparkle.length >= 3 && Math.abs(coord.sparkle[0][0] - 303) < 0.01 && Math.abs(coord.sparkle[0][1] - 322) < 0.01, JSON.stringify(coord.sparkle[0]))

// 스툴 중앙을 화면에서 눌러 손님 사진이 찍히는지(히트 판정)
const hit = await page.evaluate(async () => {
  const g = window.__catStudio
  const cv = document.querySelector('canvas.scene')
  const r = cv.getBoundingClientRect()
  const scale = Math.max(r.width / 390, r.height / 900)
  const ox = (r.width - 390 * scale) / 2
  // 스툴에 손님 한 명을 확실히 앉혀 둔다
  const cat = g.cats.find((c) => c.phase === 'queue') || g.cats.find((c) => c.phase === 'enter') || g.cats[0]
  if (cat) { cat.phase = 'sit'; cat.path = []; cat.x = 303; cat.y = 326; cat.patience = 0 }
  const before = g.state.photos
  cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + ox + 303 * scale, clientY: r.top + 326 * scale, bubbles: true, pointerType: 'touch' }))
  return { before, after: g.state.photos, seated: !!cat }
})
ok('tapping the stool centre takes the seated customer\'s photo', hit.seated && hit.after > hit.before, JSON.stringify(hit))

// 빈 스툴을 화면에서 누르면 셔터 예열 게이지가 차오르고, 예열 표시가 그 자리에 있다
const emptyTap = await page.evaluate(() => {
  const g = window.__catStudio
  const cv = document.querySelector('canvas.scene')
  const r = cv.getBoundingClientRect()
  const scale = Math.max(r.width / 390, r.height / 900)
  const ox = (r.width - 390 * scale) / 2
  g.cats = g.cats.filter((c) => c.phase !== 'sit')
  g.warm = 0.1
  g.floats = []
  const before = g.warm
  cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + ox + 303 * scale, clientY: r.top + 326 * scale, bubbles: true, pointerType: 'touch' }))
  const label = g.floats[g.floats.length - 1]
  return { before, after: g.warm, label: label ? { x: label.x, y: label.y, text: label.text } : null }
})
ok('tapping the empty stool from the screen charges the shutter gauge', emptyTap.after > emptyTap.before, JSON.stringify({ before: emptyTap.before, after: emptyTap.after }))
ok('the shutter gauge label sits on the stool', !!emptyTap.label && /셔터 예열/.test(emptyTap.label.text) && emptyTap.label.x === 303, JSON.stringify(emptyTap.label))

// ---- upgrade the camera ---------------------------------------------------
await earn(200)
// 세 장을 채워야 초반 안내가 꺼지는지 보기 위해 촬영을 마저 채운다
for (let i = 0; i < 40 && (await page.evaluate(() => window.__catStudio.state.photos)) < 3; i++) {
  await page.mouse.click(196, 430)
  await page.waitForTimeout(420)
}
const beforeUp = await st()
ok('the onboarding badge retires after three photos', beforeUp.photos >= 3 && (await page.locator('[data-testid="onboarding-badge"]').count()) === 0, 'photos=' + beforeUp.photos)
ok('the upgrade tab hints once the first upgrade is affordable', (await page.locator('[data-testid="up-hint"]').count()) > 0)
await page.getByTestId('dock-up').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-upgrade.png` })
const camBtn = page.locator('[data-testid="track-cam"] button.buy')
if ((await camBtn.count()) && !(await camBtn.isDisabled())) {
  await camBtn.click()
  await page.waitForTimeout(500)
}
const s2 = await st()
ok('camera upgrade applies', s2.camLv >= 1, 'camLv=' + s2.camLv + ' coins=' + s2.coins)
ok('the early price boost ends after the first upgrade', s2.earlyBonus === 1, 'earlyBonus=' + s2.earlyBonus)
ok('the upgrade hint badge clears once the tab is opened', (await page.locator('[data-testid="up-hint"]').count()) === 0)
await closeSheet()

// ---- hire the shooter -----------------------------------------------------
await earn(700)
await page.getByTestId('dock-staff').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-staff.png` })
const shooterBtn = page.locator('[data-testid="staff-shooter"] button.buy')
if ((await shooterBtn.count()) && !(await shooterBtn.isDisabled())) {
  await shooterBtn.click()
  await page.waitForTimeout(500)
}
await closeSheet()
const s3 = await st()
ok('the shooter cat can be hired', s3.staff.shooter === true, 'coins=' + s3.coins)
const beforeIdle = (await st())
await page.waitForTimeout(6000)
const afterIdle = (await st())
ok('idle income flows once the shooter works', afterIdle.coins > beforeIdle.coins, `${beforeIdle.coins} -> ${afterIdle.coins}`)
ok('customers cycle through the studio', afterIdle.photos > s1.photos, 'photos=' + afterIdle.photos)

// ---- dex -----------------------------------------------------------------
await page.getByTestId('dock-dex').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-dex.png` })
const dexCards = await page.locator('.dex-card').count()
const dexGot = await page.locator('.dex-card.got').count()
ok('the dex lists all 12 species', dexCards === 12, 'cards=' + dexCards)
ok('caught species are marked', dexGot >= 1, 'got=' + dexGot)
await closeSheet()

// ---- shop ----------------------------------------------------------------
await page.getByTestId('dock-shop').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-shop.png` })
await page.locator('[data-testid="shop-pass"] button').click()
await page.waitForTimeout(500)
const toastText = (await page.locator('.toast').allTextContents()).join(' | ')
const s4 = await st()
ok('shop item activates a trial', s4.shopOwned.pass === true, JSON.stringify(s4.shop))
ok('the test-version notice is shown', /테스트 버전/.test(toastText || ''), toastText || '')
ok('shop clicks are counted locally', (s4.shop.pass || 0) >= 1, JSON.stringify(s4.shop))
await closeSheet()

// ---- audio ---------------------------------------------------------------
const muteBefore = (await st()).muted
await page.getByTestId('mute').click()
await page.waitForTimeout(300)
const muteAfter = (await st()).muted
ok('audio mute toggles', muteAfter !== muteBefore, `${muteBefore} -> ${muteAfter}`)
await page.getByTestId('mute').click()
await page.waitForTimeout(200)

// ---- fever ---------------------------------------------------------------
if (!(await st()).fever) {
  await page.getByTestId('fever').click()
  await page.waitForTimeout(400)
}
const s5 = await st()
ok('fever time starts', s5.fever === true)
ok('the fever button locks during the boost', await page.getByTestId('fever').isDisabled())
const feverOn = (await page.getByTestId('fever').innerText()).replace(/\s+/g, ' ')
ok('the fever button marks the running boost', /🔥/.test(feverOn), feverOn)
await page.screenshot({ path: `${prefix}-fever.png` })

// 쿨다운 표기: 숫자만이 아니라 '대기 N초'로 구분되는지
await page.evaluate(() => { window.__catStudio.state.feverEnd = 0 })
await page.waitForTimeout(400)
const feverCool = (await page.getByTestId('fever').innerText()).replace(/\s+/g, ' ')
ok('the fever cooldown reads 대기 N초', /대기\s*\d+초/.test(feverCool), feverCool)

// ---- empty-stool tap feedback --------------------------------------------
const warm = await page.evaluate(() => {
  const g = window.__catStudio
  g.cats = g.cats.filter((c) => c.phase !== 'sit')
  const before = g.warm
  g.tapScene(196, 420)
  return { before, after: g.warm }
})
ok('tapping with no customer charges the shutter gauge', warm.after > warm.before, JSON.stringify(warm))

// ---- persistence ---------------------------------------------------------
const beforeReload = await st()
const savedRaw = await page.evaluate(() => localStorage.getItem('cat-photo-studio-tycoon-v1'))
ok('the save is written to localStorage', !!savedRaw, 'bytes=' + (savedRaw ? savedRaw.length : 0))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(2200)
const s6 = await st()
ok('coins survive a reload', s6.coins >= beforeReload.coins, `${beforeReload.coins} -> ${s6.coins}`)
ok('upgrades and staff survive a reload', s6.camLv === beforeReload.camLv && s6.staff.shooter === true, 'camLv=' + s6.camLv)
ok('the dex survives a reload', s6.dex.length >= beforeReload.dex.length, s6.dex.join(','))
ok('the shop trial survives a reload', s6.shopOwned.pass === true)
await page.screenshot({ path: `${prefix}-reload.png` })

// ---- branch sheet --------------------------------------------------------
await page.getByTestId('dock-branch').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-branch.png` })
ok('the branch sheet shows the current store', await page.locator('.branch-now').isVisible())
if (!live) {
  await page.getByRole('button', { name: '사진관 초기화' }).click()
  await page.waitForTimeout(200)
  await page.getByRole('button', { name: '취소' }).click()
  ok('reset asks before wiping', (await page.evaluate(() => window.__catStudio.state.coins)) > 0)
}
await closeSheet()

// ---- offline idle reward -------------------------------------------------
const beforeOffline = await st()
await page.evaluate(() => {
  // 게임 루프가 방금 되돌려 저장하지 않도록 업데이트를 멈춰 두고,
  // 12시간 전에 마지막 저장이 있었던 것으로 위장한다.
  window.__catStudio.update = () => {}
  window.__catStudio.saveNow = () => {}
  const k = 'cat-photo-studio-tycoon-v1'
  const d = JSON.parse(localStorage.getItem(k) || '{}')
  d.savedAt = Date.now() - 12 * 60 * 60 * 1000
  localStorage.setItem(k, JSON.stringify(d))
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1600)
const sOff = await st()
ok('coming back after a long break pays offline income', sOff.coins > beforeOffline.coins, `${beforeOffline.coins} -> ${sOff.coins}`)
ok('the welcome-back card explains the payout', await page.locator('[data-testid="offline-reward"]').isVisible())
ok('the offline payout is capped at 8 hours', !!sOff.offline && sOff.offline.seconds === 8 * 3600, JSON.stringify(sOff.offline))
await page.screenshot({ path: `${prefix}-offline.png` })
await page.locator('[data-testid="offline-reward"] .buy').click()
await page.waitForTimeout(300)
ok('the welcome-back card can be dismissed', (await page.locator('[data-testid="offline-reward"]').count()) === 0)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
ok('the offline payout is paid only once', (await page.locator('[data-testid="offline-reward"]').count()) === 0)

// final hero shot
await page.waitForTimeout(3500)
await page.screenshot({ path: `${prefix}-final.png` })

const layout = await page.evaluate(() => {
  const dock = document.querySelector('.dock').getBoundingClientRect()
  const hud = document.querySelector('.hud').getBoundingClientRect()
  return { dockTop: Math.round(dock.top), dockBottom: Math.round(dock.bottom), hudHeight: Math.round(hud.height), w: innerWidth, h: innerHeight }
})
ok('the dock sits inside the viewport', layout.dockBottom <= layout.h + 1 && layout.hudHeight < 90, JSON.stringify(layout))
ok('no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
ok('no runtime errors', errors.length === 0, errors.join(' | '))

const passed = results.filter((r) => r.pass).length
console.log(JSON.stringify({ url, passed, total: results.length, results, errors }, null, 2))
await browser.close()
if (passed !== results.length) process.exit(2)
