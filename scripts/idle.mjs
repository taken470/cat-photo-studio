import { chromium } from 'playwright'
const url = process.argv[2] || 'http://127.0.0.1:4173/'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('ERR', e.message))
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)
await page.evaluate(() => {
  const g = window.__catStudio
  g.state.coins = 5000
  g.buyStaff('shooter')
})
for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(2000)
  const info = await page.evaluate(() => {
    const g = window.__catStudio
    return {
      t: Math.round(g.time), coins: g.state.coins, photos: g.state.photos,
      shootTimer: Math.round(g.shootTimer * 10) / 10,
      cats: g.cats.map((c) => `${c.sp.id}:${c.phase}@${Math.round(c.x)},${Math.round(c.y)} path${c.path.length}`),
    }
  })
  console.log(JSON.stringify(info))
}
await browser.close()
