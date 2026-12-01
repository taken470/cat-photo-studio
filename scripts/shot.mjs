import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const out = process.argv[3] || '/workspace/tmp/shot.png'
const wait = Number(process.argv[4] || 4000)
const mode = process.argv[5] || 'fresh' // fresh | maxed | shop

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Mobile Safari/537.36',
})
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)

if (mode === 'maxed' || mode === 'shop') {
  await page.evaluate((m) => {
    const g = window.__catStudio
    g.state.coins = 2500000
    g.state.camLv = 3
    g.state.lightLv = 2
    g.state.zoneLv = 2
    g.state.decorLv = 2
    g.state.branchLv = 2
    g.state.staff = { recep: true, shooter: true, retouch: true, print: true }
    g.state.dex = Object.fromEntries(['cheese', 'calico', 'russian', 'tuxedo', 'scottish', 'siamese', 'bengal', 'vip_crown'].map((id) => [id, { count: 3, firstAt: Date.now() }]))
    if (m === 'shop') { g.state.shopOwned = { pass: true, gold: true, frame: true, backdrop: true }; g.state.shop = { pass: 4, gold: 2, frame: 1, backdrop: 3 } }
    g.state.tutorial = { tapTip: true, welcome: true }
    g.golden = m === 'shop' ? { x: 200, y: 566, dir: 1, t: 0 } : g.golden
  }, mode)
  await page.waitForTimeout(mode === 'shop' ? 3000 : 7000)
}
await page.waitForTimeout(wait)
await page.screenshot({ path: out })
const info = await page.evaluate(() => ({
  coins: document.querySelector('[data-testid="coins"]')?.textContent,
  size: { w: innerWidth, h: innerHeight },
  cats: window.__catStudio?.cats?.length,
  saved: !!localStorage.getItem('cat-photo-studio-tycoon-v1'),
}))
console.log(JSON.stringify({ info, errors }, null, 2))
await browser.close()
