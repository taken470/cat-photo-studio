// 4단계 — 연화사진관 유입 연결 검증 (여권 가이드 링크·UTM·클릭 집계)
// 사용: npm run build && node scripts/funnel-check.mjs
//
// 새 창으로 나가는 바깥 사이트는 실제로 열지 않는다.
// 라우트를 가로채 stub 페이지를 돌려주므로, 검사는 '어디로 열렸는가'만 본다.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'

const dist = new URL('../dist/', import.meta.url).pathname
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' }
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0])
  if (p === '/') p = '/index.html'
  try {
    const body = await readFile(join(dist, p))
    res.writeHead(200, { 'content-type': mime[extname(p)] || 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404)
    res.end('not found')
  }
})
await new Promise((r) => server.listen(4174, '127.0.0.1', r))
const url = 'http://127.0.0.1:4174/'

const results = []
const ok = (name, cond, extra = '') => {
  results.push({ name, pass: !!cond, extra })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`)
}

const GUIDE = 'https://yeonhwa-photo-guide.vercel.app/'

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ko-KR',
})
// 바깥 사이트 대신 stub — 검사 중 외부 요청을 만들지 않는다
const guideHits = []
await ctx.route('https://yeonhwa-photo-guide.vercel.app/**', (route) => {
  guideHits.push(route.request().url())
  return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>stub guide</title><p>guide stub</p>' })
})

const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('requestfailed', (r) => { if (!r.url().includes('yeonhwa-photo-guide')) errors.push('requestfailed: ' + r.url()) })

await page.addInitScript(() => {
  try { if (!sessionStorage.getItem('funnel-check')) { localStorage.clear(); sessionStorage.setItem('funnel-check', '1') } } catch {}
  // 45~75초 간격 이벤트가 화면을 가리지 않게 잠시 멈춘다(필요할 때 직접 start()로 연다)
  const timer = setInterval(() => {
    const w = window
    if (w.__catStudio && w.__catStudio.events) {
      w.__catStudio.events.update = () => {}
      clearInterval(timer)
    }
  }, 30)
})
await page.goto(url)
await page.waitForFunction(() => !!window.__catStudio, null, { timeout: 15000 })
await page.waitForTimeout(700)

const G = (fn, arg) => page.evaluate(fn, arg)
const counters = () => G(() => {
  const f = window.__catStudio.funnelClicks
  return { ...f, saved: JSON.parse(localStorage.getItem('cat-photo-studio-tycoon-v1') || '{}').funnel || null }
})
const openPanel = async (key) => {
  if (await page.locator('.sheet').count()) await page.locator('.sheet-head .icon-btn').click()
  await page.locator(`[data-testid=dock-${key}]`).click()
  await page.waitForTimeout(350)
}
const closeSheet = async () => {
  if (await page.locator('.sheet').count()) {
    await page.locator('.sheet-head .icon-btn').click()
    await page.waitForTimeout(250)
  }
}
/** 링크 클릭 → 새 창 URL 회수 (stub 라우트로 열린다) */
const clickAndFollow = async (locator) => {
  const [popup] = await Promise.all([ctx.waitForEvent('page', { timeout: 5000 }), locator.click()])
  await popup.waitForLoadState('domcontentloaded').catch(() => {})
  const opened = popup.url()
  await popup.close()
  return opened
}

// --------------------------------------------------------- 1. 지점 패널 카드
await openPanel('branch')
const modelCard = page.locator('[data-testid=model-card]')
ok('지점 패널에 본점 모델 카드가 있다', await modelCard.isVisible())
const cardText = await modelCard.innerText()
ok('카드 문구가 실제 모델을 밝힌다', /이 게임의 실제 모델: 일산 대화역 연화사진관/.test(cardText), cardText.split('\n').join(' / '))
ok('카드가 1:1 보정을 안내한다', /1:1 보정/.test(cardText))
const branchLink = page.locator('[data-testid=funnel-branch]')
const branchHref = await branchLink.getAttribute('href')
const branchTarget = await branchLink.getAttribute('target')
const branchRel = await branchLink.getAttribute('rel')
ok('지점 카드 링크 URL·UTM', branchHref === `${GUIDE}?utm_source=cat_game&utm_medium=branch`, branchHref || '')
ok('지점 카드 링크는 새 창·noopener', branchTarget === '_blank' && /noopener/.test(branchRel || ''), `target=${branchTarget} rel=${branchRel}`)
ok('지점 카드 버튼 문구', /규격 가이드 · 예약 보기/.test(await branchLink.innerText()), await branchLink.innerText())
const c0 = await counters()
ok('처음에는 클릭 집계가 0', c0.total === 0, JSON.stringify(c0))
const openedBranch = await clickAndFollow(branchLink)
ok('지점 카드 링크가 지점 UTM으로 새 창에 열린다', openedBranch === `${GUIDE}?utm_source=cat_game&utm_medium=branch`, openedBranch)
await page.waitForTimeout(250)
const c1 = await counters()
ok('지점 클릭이 이 기기에 집계된다', c1.branch === 1 && c1.total === 1, JSON.stringify(c1))
ok('클릭 집계가 localStorage에 저장된다(상점 클릭과 같은 저장)', !!c1.saved && c1.saved.branch === 1, JSON.stringify(c1.saved))
ok('카드가 이 기기의 클릭 수를 보여 준다', /1번 다녀갔사옵니다/.test(await page.locator('[data-testid=funnel-branch-count]').innerText()), await page.locator('[data-testid=funnel-branch-count]').innerText())
await page.screenshot({ path: '/workspace/downloads/cat-studio-funnel-branch.png' })
await closeSheet()

// -------------------------------------------------------------- 2. 도감 배지
await openPanel('dex')
const badge = page.locator('[data-testid=model-badge]')
ok('도감 하단에 모델 배지가 있다', await badge.isVisible())
ok('배지가 일산 대화역 연화사진관을 밝힌다', /일산 대화역/.test(await badge.innerText()) && /연화사진관/.test(await badge.innerText()), (await badge.innerText()).split('\n').join(' / '))
const dexHref = await page.locator('[data-testid=funnel-dex]').getAttribute('href')
ok('도감 배지 링크 URL·UTM', dexHref === `${GUIDE}?utm_source=cat_game&utm_medium=dex`, dexHref || '')
const openedDex = await clickAndFollow(page.locator('[data-testid=funnel-dex]'))
ok('도감 배지 링크가 도감 UTM으로 열린다', openedDex === `${GUIDE}?utm_source=cat_game&utm_medium=dex`, openedDex)
await page.waitForTimeout(250)
const c2 = await counters()
ok('도감 클릭도 자리별로 집계된다', c2.dex === 1 && c2.branch === 1 && c2.total === 2, JSON.stringify(c2))
await page.screenshot({ path: '/workspace/downloads/cat-studio-funnel-dex.png' })
await closeSheet()

// ------------------------------------------------- 3. 상점 집계와 나란히 표시
await openPanel('shop')
await page.locator('[data-testid="shop-pass"] button').click()
await page.waitForTimeout(300)
const shopTally = await page.locator('.testbox').innerText()
const funnelTally = await page.locator('[data-testid=funnel-clicks]').innerText()
ok('상점 테스트 집계 옆에 유입 클릭 집계가 함께 보인다', /총 체험 클릭 1회/.test(shopTally) && /여권 가이드로 나간 클릭 2회/.test(funnelTally), funnelTally.replace(/\n/g, ' '))
await page.screenshot({ path: '/workspace/downloads/cat-studio-funnel-shop.png' })
await closeSheet()

// ------------------------------------------- 4. 여권 퀴즈 결과 카드의 링크
await G(() => window.__catStudio.events.start('quiz'))
await page.waitForSelector('[data-testid=event-quiz]', { timeout: 4000 })
ok('퀴즈를 열면 결과 전에는 유입 링크가 없다', (await page.locator('[data-testid=funnel-quiz]').count()) === 0)
const quizInfo = await G(() => {
  const g = window.__catStudio
  return { answer: g.events.quiz.q.answer, options: g.events.quiz.q.options.length }
})
await page.locator(`[data-testid=quiz-opt-${quizInfo.answer}]`).click()
await page.waitForSelector('[data-testid=quiz-result]', { timeout: 3000 })
const quizLink = page.locator('[data-testid=funnel-quiz]')
ok('퀴즈 정답 결과 카드에 유입 링크가 있다', await quizLink.isVisible())
ok('퀴즈 링크 문구', /진짜 여권사진 규격 보러가기 · 일산 연화사진관/.test(await quizLink.innerText()), await quizLink.innerText())
const quizHref = await quizLink.getAttribute('href')
ok('퀴즈 링크 URL·UTM', quizHref === `${GUIDE}?utm_source=cat_game&utm_medium=quiz`, quizHref || '')
ok('퀴즈 링크는 새 창·noopener', (await quizLink.getAttribute('target')) === '_blank' && /noopener/.test((await quizLink.getAttribute('rel')) || ''))
await page.screenshot({ path: '/workspace/downloads/cat-studio-funnel-quiz.png' })
const openedQuiz = await clickAndFollow(quizLink)
ok('퀴즈 링크가 퀴즈 UTM으로 새 창에 열린다', openedQuiz === `${GUIDE}?utm_source=cat_game&utm_medium=quiz`, openedQuiz)
await page.waitForTimeout(250)
const c3 = await counters()
ok('퀴즈 클릭이 집계된다', c3.quiz === 1 && c3.total === 3, JSON.stringify(c3))
ok('링크를 눌러도 퀴즈 결과 카드는 그대로다', await page.locator('[data-testid=quiz-result]').isVisible())
await page.locator('[data-testid=quiz-next]').click()
await page.waitForTimeout(250)
ok('확인을 누르면 퀴즈가 닫힌다', (await page.locator('[data-testid=event-quiz]').count()) === 0)

// 오답 결과에도 링크가 있어야 한다
const wrongPick = await G(() => {
  const g = window.__catStudio
  g.events.start('quiz')
  const q = g.events.quiz.q
  const wrong = q.options.map((_, i) => i).find((i) => i !== q.answer)
  g.events.answer(wrong)
  return wrong
})
await page.waitForSelector('[data-testid=event-quiz]', { timeout: 3000 })
ok('퀴즈 오답 결과 카드에도 유입 링크가 있다', (await page.locator('[data-testid=event-quiz] [data-testid=funnel-quiz]').count()) === 1, `picked=${wrongPick}`)
await G(() => window.__catStudio.events.dismiss())
await page.waitForTimeout(200)

// ---------------------------------------- 5. 긴급 손님 완료 카드의 링크
const urgent = await G(() => {
  const g = window.__catStudio
  g.events.start('urgent')
  const u = g.events.urgent
  for (let i = 0; i < u.order.taps; i++) g.events.tapUrgent()
  return { taps: u.order.taps, ok: u.result ? u.result.ok : null, resultSec: 6 }
})
await page.waitForSelector('[data-testid=urgent-result]', { timeout: 3000 })
const urgentLink = page.locator('[data-testid=event-urgent] [data-testid=funnel-urgent]')
ok('긴급 완료 카드에 유입 링크가 있다', await urgentLink.isVisible(), `taps=${urgent.taps} ok=${urgent.ok}`)
const urgentHref = await urgentLink.getAttribute('href')
ok('긴급 링크 URL·UTM', urgentHref === `${GUIDE}?utm_source=cat_game&utm_medium=urgent`, urgentHref || '')
await page.screenshot({ path: '/workspace/downloads/cat-studio-funnel-urgent.png' })
const openedUrgent = await clickAndFollow(urgentLink)
ok('긴급 링크가 긴급 UTM으로 새 창에 열린다', openedUrgent === `${GUIDE}?utm_source=cat_game&utm_medium=urgent`, openedUrgent)
await page.waitForTimeout(250)
const c4 = await counters()
ok('긴급 클릭이 집계된다', c4.urgent === 1 && c4.total === 4, JSON.stringify(c4))
await G(() => window.__catStudio.events.dismiss())
await page.waitForTimeout(200)

// --------------------------------------------- 6. 저장·새로고침·초기화 유지
await G(() => window.__catStudio.saveNow())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => !!window.__catStudio, null, { timeout: 15000 })
await page.waitForTimeout(700)
const c5 = await counters()
ok('새로고침 뒤에도 클릭 집계가 남는다', c5.quiz === 1 && c5.urgent === 1 && c5.branch === 1 && c5.dex === 1, JSON.stringify(c5))
ok('바깥 사이트 요청은 stub으로만 처리됐다', guideHits.length === 4, `${guideHits.length}건: ${guideHits.map((u) => u.split('?')[1]).join(' | ')}`)

await openPanel('branch')
await page.getByRole('button', { name: '사진관 초기화' }).click()
await page.waitForTimeout(200)
await page.getByRole('button', { name: '초기화', exact: true }).click()
await page.waitForTimeout(400)
const c6 = await counters()
ok('사진관을 초기화해도 링크 클릭 기록은 남는다', c6.total === 4, JSON.stringify(c6))
ok('초기화 뒤에도 지점 카드는 그대로다', await page.locator('[data-testid=model-card]').isVisible())
await closeSheet()

// --------------------------------------------------- 7. 게임 기능 무손상 확인
const play = await G(async () => {
  const g = window.__catStudio
  const before = g.state.coins
  for (let i = 0; i < 20; i++) { g.tapScene(303, 326); await new Promise((r) => setTimeout(r, 40)) }
  return { before, after: g.state.coins, photos: g.state.photos, cats: g.cats.length }
})
ok('링크를 넣은 뒤에도 촬영·수익이 그대로 동작한다', play.after > play.before && play.photos > 0, JSON.stringify(play))

ok('콘솔/페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))

const pass = results.filter((r) => r.pass).length
console.log(`\n${pass}/${results.length} 통과`)
await browser.close()
server.close()
process.exit(pass === results.length ? 0 : 1)
