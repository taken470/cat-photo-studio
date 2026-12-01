// 라이브 배포 확인 — cat-photo-studio.vercel.app 에서 4단계 유입 연결이 실제로 동작하는지
import { readdirSync } from 'node:fs'
import { chromium } from 'playwright'

// 지금 로컬에서 빌드한 번들 이름 — 라이브가 같은 번들을 서빙하는지 대조한다
const localAssets = readdirSync(new URL('../dist/assets/', import.meta.url))
const localJs = localAssets.find((f) => /^index-.*\.js$/.test(f)) || ''
const localCss = localAssets.find((f) => /^index-.*\.css$/.test(f)) || ''

const URL_LIVE = 'https://cat-photo-studio.vercel.app/'
const GUIDE = 'https://yeonhwa-photo-guide.vercel.app/'
const out = []
const ok = (n, c, e = '') => { out.push(`${c ? 'PASS' : 'FAIL'}  ${n}${e ? '  — ' + e : ''}`) }

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' })
const hits = []
await ctx.route('https://yeonhwa-photo-guide.vercel.app/**', (route) => { hits.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>ok' }) })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(URL_LIVE, { waitUntil: 'networkidle' })
await page.waitForFunction(() => !!window.__catStudio, null, { timeout: 20000 })
await page.waitForTimeout(1200)
ok('라이브 로드', await page.locator('canvas.scene').isVisible(), URL_LIVE)

const hash = await page.evaluate(() => [...document.scripts].map((s) => s.src).find((u) => u.includes('/assets/')) || '')
ok('새 번들 서빙(로컬 빌드와 동일)', hash.endsWith(localJs) && !!localJs, `${hash.split('/').pop()} / 로컬 ${localJs} ${localCss}`)

await page.evaluate(() => { window.__catStudio.events.update = () => {} })
await page.getByTestId('dock-branch').click()
await page.waitForTimeout(500)
const card = await page.locator('[data-testid=model-card]').innerText()
ok('지점 카드', /이 게임의 실제 모델: 일산 대화역 연화사진관/.test(card), card.split('\n').filter(Boolean).slice(0, 2).join(' / '))
const href = await page.locator('[data-testid=funnel-branch]').getAttribute('href')
ok('지점 링크 UTM', href === `${GUIDE}?utm_source=cat_game&utm_medium=branch`, href)
await page.screenshot({ path: '/workspace/downloads/cat-studio-live-funnel.png' })
await page.locator('[data-testid=funnel-branch]').click()
await page.waitForTimeout(400)
ok('지점 링크 클릭 집계', (await page.evaluate(() => window.__catStudio.funnelClicks.branch)) === 1, JSON.stringify(await page.evaluate(() => window.__catStudio.funnelClicks)))
await page.locator('.sheet-head button').click()
await page.waitForTimeout(300)

await page.getByTestId('dock-dex').click()
await page.waitForTimeout(400)
ok('도감 배지', await page.locator('[data-testid=model-badge]').isVisible(), (await page.locator('[data-testid=model-badge]').innerText()).replace(/\n/g, ' / '))
await page.screenshot({ path: '/workspace/downloads/cat-studio-live-funnel-dex.png' })
await page.locator('.sheet-head button').click()
await page.waitForTimeout(250)

// ------------------------------------- 폴라로이드 사진첩 (민지 D팩)
await page.getByTestId('dock-dex').click()
await page.waitForTimeout(300)
await page.getByTestId('tab-album').click()
await page.waitForTimeout(400)
const albumOpen = (await page.locator('.sheet-head h2').innerText()).includes('폴라로이드')
await page.locator('.sheet-head button').click()
await page.waitForTimeout(250)
await page.evaluate(() => {
  const g = window.__catStudio
  g.state.tutorial = { ...g.state.tutorial, welcome: true }
  const cat = g.cats.find((c) => c.phase === 'sit')
  if (cat) g.takePhoto(cat)
})
await page.waitForTimeout(500)
await page.getByTestId('dock-dex').click()
await page.waitForTimeout(300)
await page.getByTestId('tab-album').click()
await page.waitForTimeout(700)
const cards = await page.locator('.pol-card').count()
ok('사진첩 탭이 열리고 폴라로이드가 담긴다', albumOpen && cards >= 1, `카드 ${cards}장`)
await page.locator('.sheet').screenshot({ path: '/workspace/downloads/cat-studio-live-album.png' })
await page.locator('.sheet-head button').click()
await page.waitForTimeout(250)

const answer = await page.evaluate(() => {
  const g = window.__catStudio
  g.events.start('quiz')
  return g.events.quiz.q.answer
})
await page.waitForSelector('[data-testid=event-quiz]', { timeout: 4000 })
await page.locator(`[data-testid=quiz-opt-${answer}]`).click()
await page.waitForSelector('[data-testid=quiz-result]', { timeout: 3000 })
const qHref = await page.locator('[data-testid=funnel-quiz]').getAttribute('href')
ok('퀴즈 결과 링크', qHref === `${GUIDE}?utm_source=cat_game&utm_medium=quiz`, qHref)
await page.screenshot({ path: '/workspace/downloads/cat-studio-live-funnel-quiz.png' })
await page.locator('[data-testid=funnel-quiz]').click()
await page.waitForTimeout(400)
ok('퀴즈 링크 클릭 집계', (await page.evaluate(() => window.__catStudio.funnelClicks.quiz)) === 1)
await page.locator('[data-testid=quiz-next]').click()
await page.waitForTimeout(300)

const taps = await page.evaluate(() => {
  const g = window.__catStudio
  g.events.start('urgent')
  const u = g.events.urgent
  for (let i = 0; i < u.order.taps; i++) g.events.tapUrgent()
  return u.order.taps
})
await page.waitForSelector('[data-testid=urgent-result]', { timeout: 3000 })
const uHref = await page.locator('[data-testid=funnel-urgent]').getAttribute('href')
ok('긴급 완료 링크', uHref === `${GUIDE}?utm_source=cat_game&utm_medium=urgent`, `${uHref} (taps ${taps})`)
await page.screenshot({ path: '/workspace/downloads/cat-studio-live-funnel-urgent.png' })
await page.evaluate(() => window.__catStudio.events.dismiss())

await page.getByTestId('dock-shop').click()
await page.waitForTimeout(400)
const tally = await page.locator('[data-testid=funnel-clicks]').innerText()
ok('상점 옆 유입 집계', /여권 가이드로 나간 클릭 2회/.test(tally), tally)
await page.screenshot({ path: '/workspace/downloads/cat-studio-live-funnel-shop.png' })
await page.locator('.sheet-head button').click()

ok('링크 나간 곳은 stub만', hits.length === 2, hits.map((h) => h.split('?')[1]).join(' | '))
ok('콘솔 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '))

console.log(out.join('\n'))
console.log(`\n${out.filter((l) => l.startsWith('PASS')).length}/${out.length} 통과`)
await browser.close()
