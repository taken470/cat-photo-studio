import { chromium } from 'playwright'

const url = 'https://cat-photo-studio.vercel.app/'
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
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)

const waitSeated = async (ms = 12000) => {
  const start = Date.now()
  while (Date.now() - start < ms) {
    const seated = await page.evaluate(() => window.__catStudio.cats.some((c) => c.phase === 'sit'))
    if (seated) return true
    await page.waitForTimeout(350)
  }
  return false
}

// 1) first play: a busy queue, a customer on the stool, the flash of a shot
await page.waitForTimeout(6500)
await waitSeated(15000)
await page.mouse.click(196, 430)
await page.waitForTimeout(110)
await page.screenshot({ path: '/workspace/downloads/cat-studio-live-1.png' })
await page.waitForTimeout(1200)

// 2) fully upgraded studio during fever time
await page.evaluate(() => {
  const g = window.__catStudio
  g.state.coins = 1285000
  g.state.camLv = 3
  g.state.lightLv = 2
  g.state.zoneLv = 2
  g.state.decorLv = 2
  g.state.branchLv = 1
  g.state.staff = { recep: true, shooter: true, retouch: true, print: true }
  g.state.shop = { pass: 3, gold: 2, frame: 1, backdrop: 2 }
  g.state.shopOwned = { pass: true, gold: true, frame: true, backdrop: true }
  g.state.dex = Object.fromEntries(
    ['cheese', 'calico', 'russian', 'tuxedo', 'scottish', 'siamese', 'bengal', 'persian', 'vip_crown'].map((id) => [id, { count: 2, firstAt: Date.now() }]),
  )
  g.golden = { x: 220, y: 566, dir: 1, t: 0 }
  g.startFever()
})
await page.waitForTimeout(7000)
await page.addStyleTag({ content: '.toasts{display:none!important}' })
await page.mouse.click(196, 430)
await page.waitForTimeout(120)
await page.screenshot({ path: '/workspace/downloads/cat-studio-live-2.png' })

// 3) dex on the live build
await page.waitForTimeout(1500)
await page.getByTestId('dock-dex').click()
await page.waitForTimeout(700)
await page.screenshot({ path: '/workspace/downloads/cat-studio-live-3.png' })

const info = await page.evaluate(() => ({
  coins: document.querySelector('[data-testid="coins"]')?.textContent,
  photos: window.__catStudio.state.photos,
  dex: Object.keys(window.__catStudio.state.dex).length,
  cats: window.__catStudio.cats.length,
  mult: Math.round(window.__catStudio.mult),
}))
console.log(JSON.stringify(info))
await browser.close()
