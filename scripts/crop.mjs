import { chromium } from 'playwright'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
await page.goto('https://cat-photo-studio.vercel.app/', { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
await page.evaluate(() => {
  const g = window.__catStudio
  g.state.coins = 900000
  g.state.camLv = 3; g.state.lightLv = 2; g.state.zoneLv = 2; g.state.decorLv = 2; g.state.branchLv = 1
  g.state.staff = { recep: true, shooter: true, retouch: true, print: true }
})
await page.waitForTimeout(9000)
await page.screenshot({ path: '/workspace/tmp/crop-photo.png', clip: { x: 190, y: 240, width: 200, height: 220 } })
await page.screenshot({ path: '/workspace/tmp/crop-print.png', clip: { x: 180, y: 420, width: 210, height: 230 } })
const info = await page.evaluate(() => window.__catStudio.cats.map((c) => `${c.sp.id}:${c.phase}:${Math.round(c.x)},${Math.round(c.y)}`))
console.log(JSON.stringify(info))
await browser.close()
