import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const out = process.argv[3] || '/workspace/tmp/dbg.png'
const mode = process.argv[4] || 'fresh'

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
if (mode !== 'fresh') {
  await page.evaluate((m) => {
    const g = window.__catStudio
    g.state.coins = 2500000
    g.state.camLv = 3; g.state.lightLv = 2; g.state.zoneLv = 2; g.state.decorLv = 2; g.state.branchLv = 3
    g.state.staff = { recep: true, shooter: true, retouch: true, print: true }
    g.state.tutorial = { welcome: true, tapTip: true }
    if (m === 'shop') { g.state.shopOwned = { pass: true, gold: true, frame: true, backdrop: true }; g.applyShopVisuals?.() }
  }, mode)
}
await page.waitForTimeout(8000)
await page.screenshot({ path: out })
const info = await page.evaluate(() => {
  const g = window.__catStudio
  return {
    coins: g.state.coins,
    photos: g.state.photos,
    cats: g.cats.map((c) => ({ sp: c.sp.id, ph: c.phase, x: Math.round(c.x), y: Math.round(c.y), slot: c.slot, path: c.path.length })),
  }
})
console.log(JSON.stringify({ info, errors }, null, 2))
await browser.close()
