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

// ---- tap the photo zone ---------------------------------------------------
await tap(12)
await page.waitForTimeout(2200)
await tap(12)
const s1 = await st()
ok('tapping earns coins', s1.coins > 0, `${s0.coins} -> ${s1.coins}`)
ok('tapping takes photos of seated cats', s1.photos >= 1, 'photos=' + s1.photos)
ok('the dex records the first customer', s1.dex.length >= 1, s1.dex.join(','))

// ---- upgrade the camera ---------------------------------------------------
await earn(200)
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
await page.screenshot({ path: `${prefix}-fever.png` })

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
