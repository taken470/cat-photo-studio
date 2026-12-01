// 민지 QA(`d795538`) UI 결함 3건 회귀 검사
//   1) 말풍선 넘침 — 최대 168px·두 줄 자동 줄바꿈·높이 가변, 테두리 밖 글자 없음
//   2) 피버 리본 ↔ 토스트 겹침 — 피버 중 토스트가 리본 아래로 내려간다
//   3) 토스트 중복 — 같은 제목은 교체, 동시 2개, 퀴즈·긴급 모달이 뜨면 비운다
// 사용: npm run build && node scripts/ui-fix-check.mjs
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
await new Promise((r) => server.listen(4176, '127.0.0.1', r))
const url = 'http://127.0.0.1:4176/'

const results = []
const ok = (name, cond, extra = '') => {
  results.push({ name, pass: !!cond, extra })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`)
}

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
await page.addInitScript(() => {
  try { if (!sessionStorage.getItem('ui-fix-check')) { localStorage.clear(); sessionStorage.setItem('ui-fix-check', '1') } } catch {}
})
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForFunction(() => !!(window.__catStudio && window.__catStudioBubble), null, { timeout: 15000 })
await page.waitForTimeout(600)
// 이벤트가 검사 도중 화면을 가리지 않게 잠시 멈춘다(필요할 때 직접 start())
await page.evaluate(() => { window.__catStudio.events.update = () => {} })

const G = (fn, arg) => page.evaluate(fn, arg)

// ------------------------------------------------- 1. 말풍선 줄바꿈·넘침 없음
const allLines = await G(() => {
  const d = window.__catStudioDialogues
  const pool = new Set()
  for (const sp of Object.keys(d.SPECIES_LINES)) {
    for (const spot of Object.keys(d.SPECIES_LINES[sp])) for (const l of d.SPECIES_LINES[sp][spot]) pool.add(l)
  }
  for (const spot of Object.keys(d.COMMON_LINES)) for (const l of d.COMMON_LINES[spot]) pool.add(l)
  for (const l of d.FEVER_LINES) pool.add(l)
  return [...pool]
})
const layoutAll = await G((lines) => {
  const { bubbleLayout } = window.__catStudioBubble
  const c = document.createElement('canvas').getContext('2d')
  const bad = []
  let widest = 0
  let tallest = 0
  let twoLine = 0
  for (const text of lines) {
    const L = bubbleLayout(text, 195, 300, c)
    widest = Math.max(widest, L.w)
    tallest = Math.max(tallest, L.h)
    if (L.lines.length === 2) twoLine++
    c.font = `700 8.6px ${getComputedStyle(document.body).fontFamily}`
    const inner = L.w - 14
    for (const line of L.lines) if (c.measureText(line).width > inner + 0.5) bad.push([text, line])
    if (L.lines.length > 2) bad.push([text, 'lines>' + L.lines.length])
    if (L.w > 168.5) bad.push([text, 'w=' + L.w])
    if (L.bx < 4 || L.bx + L.w > 390 - 4 + 0.5) bad.push([text, 'bx=' + L.bx])
    if (L.by < 30) bad.push([text, 'by=' + L.by])
  }
  return { count: lines.length, bad: bad.slice(0, 5), badCount: bad.length, widest, tallest, twoLine }
}, allLines)
ok('대사 전체가 말풍선 안에 들어온다', layoutAll.badCount === 0, `${layoutAll.count}줄 중 문제 ${layoutAll.badCount}건 ${layoutAll.bad.length ? JSON.stringify(layoutAll.bad[0]) : ''}`)
ok('말풍선 폭은 최대 168px', layoutAll.widest <= 168.5, `최대 ${layoutAll.widest}px`)
ok('긴 대사는 두 줄로 접힌다(높이 가변)', layoutAll.twoLine > 0 && layoutAll.tallest > 18 && layoutAll.tallest <= 30, `두 줄 ${layoutAll.twoLine}건 · 최대 높이 ${layoutAll.tallest}px`)

// 실제 픽셀 검사 — 오프스크린에 그려 글자(#6B4F3A)가 말풍선 밖으로 나가는지
const pixel = await G(() => {
  const { bubbleLayout, drawBubble } = window.__catStudioBubble
  const W = 390
  const H = 220
  const texts = [
    '여권 발급 신청일 전 6개월 이내에 촬영한 사진이어야 한다냥',
    '머리 길이(정수리부터 턱까지)는 3.2~3.6cm 사이여야 합니다',
    '아주아주긴한국어어절테스트문장입니다정말로길게이어지는문장이라냥',
    'ㄱ'.repeat(120),
  ]
  const out = []
  for (const text of texts) {
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    const c = cv.getContext('2d')
    c.fillStyle = '#101010'
    c.fillRect(0, 0, W, H)
    drawBubble(c, text, 195, 170)
    const L = bubbleLayout(text, 195, 170, c)
    const img = c.getImageData(0, 0, W, H).data
    let inside = 0
    let outside = 0
    let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4
        // 글자색 #6B4F3A 와 아주 가까운 픽셀만 (테두리 rgba(150,112,80,.35)·배경 제외)
        const near = Math.abs(img[i] - 0x6b) <= 10 && Math.abs(img[i + 1] - 0x4f) <= 10 && Math.abs(img[i + 2] - 0x3a) <= 10
        if (!near) continue
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
        const inBox = x >= L.bx - 1 && x <= L.bx + L.w + 1 && y >= L.by - 1 && y <= L.by + L.h + 1
        if (inBox) inside++
        else outside++
      }
    }
    out.push({ text: text.slice(0, 14), L, inside, outside, ink: [minX, minY, maxX, maxY] })
  }
  return out
})
ok('실제 픽셀도 말풍선 테두리 밖으로 넘치지 않는다', pixel.every((p) => p.outside === 0),
  JSON.stringify(pixel.map((p) => ({ text: p.text, box: [p.L.bx, p.L.by, p.L.w, p.L.h], outside: p.outside }))))
ok('말풍선 글자가 실제로 그려졌다(빈 상자 아님)', pixel.slice(0, 3).every((p) => p.inside > 20), JSON.stringify(pixel.slice(0, 3).map((p) => [p.text, p.inside])))

// 게임 화면에서 긴 대사 말풍선이 두 줄로 그려지는 모습
await G((text) => {
  const g = window.__catStudio
  const cat = g.cats.find((c) => c.phase === 'sit') || g.cats[0]
  if (cat) cat.bubble = { text, until: Date.now() + 20000 }
  for (const c of g.cats) if (c !== cat) c.bubble = null
}, allLines.slice().sort((a, b) => b.length - a.length)[0])
await page.waitForTimeout(260)
await page.screenshot({ path: '/workspace/downloads/cat-studio-fix-bubble.png' })

// ------------------------------------------------- 2. 피버 리본 ↔ 토스트 겹침
const laying = async () => G(() => {
  const r = (sel) => {
    const el = document.querySelector(sel)
    if (!el) return null
    const b = el.getBoundingClientRect()
    return { top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), h: +b.height.toFixed(1) }
  }
  return { ribbon: r('.fever-ribbon'), toasts: r('.toasts'), toast: r('.toast') }
})
await G(() => { const g = window.__catStudio; g.clearToasts(); g.pushToast('토스트 자리 확인', '겹침 검사') })
await page.waitForTimeout(420)
const normal = await laying()
ok('피버가 아닐 때 토스트는 72px 아래에서 시작', !normal.ribbon && normal.toasts && normal.toasts.top >= 70 && normal.toasts.top <= 76, JSON.stringify(normal.toasts))
const feverOk = await G(() => window.__catStudio.startFever())
await G(() => window.__catStudio.pushToast('피버 중 토스트', '리본과 겹치면 안 된다냥'))
await page.waitForTimeout(500)
const feverLay = await laying()
ok('피버 시작', feverOk === true)
ok('피버 리본이 보인다', !!feverLay.ribbon && feverLay.ribbon.h > 10, JSON.stringify(feverLay.ribbon))
ok('피버 중 토스트는 리본 아래로 내려간다', !!feverLay.toasts && feverLay.toasts.top >= feverLay.ribbon.bottom + 4, `리본 ${feverLay.ribbon && feverLay.ribbon.bottom}px · 토스트 ${feverLay.toasts && feverLay.toasts.top}px`)
const cover = await G(() => {
  const rb = document.querySelector('.fever-ribbon').getBoundingClientRect()
  const ts = [...document.querySelectorAll('.toast')].map((el) => el.getBoundingClientRect())
  return { ribbon: { t: rb.top, b: rb.bottom }, overlap: ts.some((t) => t.top < rb.bottom - 0.5 && t.bottom > rb.top + 0.5) }
})
ok('리본과 토스트 사각형이 겹치지 않는다', cover.overlap === false, JSON.stringify(cover))
await page.screenshot({ path: '/workspace/downloads/cat-studio-fix-fever-toast.png' })
await G(() => { const g = window.__catStudio; g.state.feverEnd = 0; g.state.feverReady = Date.now() + 30000 })
await page.waitForTimeout(400)

// -------------------------------------------------------- 3. 토스트 중복 정리
await G(() => { const g = window.__catStudio; g.clearToasts(); g.toastId = (g.toastId || 0) + 100 })
await page.waitForTimeout(400)
await G(() => { const g = window.__catStudio; for (let i = 0; i < 4; i++) g.pushToast('셔터 예열 완료!', '다음 손님은 예열된 셔터로 ' + i) })
await page.waitForTimeout(420)
const dupEngine = await G(() => window.__catStudio.toasts.map((t) => t.title))
const dupUi = await page.locator('.toast').allTextContents()
ok('같은 제목 토스트는 엔진에서 하나로 교체된다', dupEngine.filter((t) => t === '셔터 예열 완료!').length === 1, JSON.stringify(dupEngine))
ok('화면에도 같은 제목은 하나만', dupUi.filter((t) => t.includes('셔터 예열 완료!')).length === 1, JSON.stringify(dupUi.map((t) => t.split('\n')[0])))
ok('교체된 토스트는 최신 부제로 갱신된다', dupUi.some((t) => t.includes('예열된 셔터로 3')), JSON.stringify(dupUi))

await G(() => { const g = window.__catStudio; g.pushToast('두 번째 토스트', 'b'); g.pushToast('세 번째 토스트', 'c') })
await page.waitForTimeout(450)
const capEngine = await G(() => window.__catStudio.toasts.map((t) => t.title))
const capUi = await page.locator('.toast').count()
ok('엔진 토스트는 최대 2개만 보관', capEngine.length <= 2, JSON.stringify(capEngine))
ok('화면 토스트도 최대 2개', capUi <= 2, 'toast=' + capUi)
await G(() => { const g = window.__catStudio; g.pushToast('네 번째 토스트', 'd') })
await page.waitForTimeout(450)
ok('새 토스트가 와도 화면은 2개를 넘지 않는다', (await page.locator('.toast').count()) <= 2, 'toast=' + (await page.locator('.toast').count()))
await page.screenshot({ path: '/workspace/downloads/cat-studio-fix-toast-cap.png' })

// 모달이 뜨면 토스트가 비워진다
await G(() => { const g = window.__catStudio; g.pushToast('모달 전 토스트', 'x'); g.events.start('quiz') })
await page.waitForSelector('[data-testid=event-quiz]', { timeout: 4000 })
await page.waitForTimeout(420)
ok('퀴즈 모달이 뜨면 토스트가 비워진다', (await page.locator('.toast').count()) === 0 && (await G(() => window.__catStudio.toasts.length)) === 0)
await G(() => window.__catStudio.events.dismiss())
await page.waitForTimeout(300)
await G(() => window.__catStudio.events.start('urgent'))
await page.waitForSelector('[data-testid=event-urgent]', { timeout: 4000 })
await page.waitForTimeout(420)
ok('긴급 손님 모달이 떠도 토스트가 비워진다', (await page.locator('.toast').count()) === 0)
await G(() => window.__catStudio.events.dismiss())
await page.waitForTimeout(300)

// 모달 뒤에도 토스트가 다시 뜬다
await G(() => window.__catStudio.pushToast('모달 뒤 토스트', '다시 보인다냥'))
await page.waitForTimeout(420)
ok('모달을 닫으면 토스트가 다시 뜬다', (await page.locator('.toast').count()) === 1, (await page.locator('.toast').allTextContents()).join(' | '))

ok('콘솔/페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))

const pass = results.filter((r) => r.pass).length
console.log(`\n${pass}/${results.length} 통과`)
await browser.close()
server.close()
process.exit(pass === results.length ? 0 : 1)
