// 여권 퀴즈 · 긴급 손님 · 품종별 말풍선 확장팩 검증 — 헤드리스 크로미움
// 사용: npm run build && node tools/events-check.mjs
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'

const dist = new URL('../dist/', import.meta.url).pathname
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' }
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
await new Promise((r) => server.listen(4173, '127.0.0.1', r))
const url = 'http://127.0.0.1:4173/'

const results = []
const ok = (name, cond, extra = '') => {
  results.push({ name, pass: !!cond, extra })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`)
}

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 390, height: 780 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
  locale: 'ko-KR',
})
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()))

await page.addInitScript(() => {
  // 첫 로드에서만 저장소를 비운다 (새로고침 검사에서 기록이 지워지지 않게)
  try { if (!sessionStorage.getItem('evt-check')) { localStorage.clear(); sessionStorage.setItem('evt-check', '1') } } catch {}
})
await page.goto(url)
await page.waitForFunction(() => !!(window.__catStudio && window.__catStudioDialogues), null, { timeout: 15000 })
await page.waitForTimeout(400)

const G = (fn, arg) => page.evaluate(fn, arg)
const snapshot = () => G(() => {
  const g = window.__catStudio
  return {
    coins: g.state.coins,
    photos: g.state.photos,
    tapValue: g.tapValue,
    quizOpen: !!g.events.quiz,
    urgentOpen: !!g.events.urgent,
    timer: g.events.timer,
    correct: g.events.correct,
    wrong: g.events.wrong,
    urgentDone: g.events.urgentDone,
    feverReady: g.state.feverReady,
    savedQuiz: { ...g.state.quiz },
  }
})
const dismiss = () => G(() => { window.__catStudio.events.dismiss() })

// --------------------------------------------------------------- 1. 기본 로드
const canvasInfo = await G(() => {
  const c = document.querySelector('canvas.scene')
  return c ? { w: c.width, h: c.height } : null
})
ok('캔버스 렌더링 (빈 화면 아님)', !!canvasInfo && canvasInfo.w > 0 && canvasInfo.h > 0, canvasInfo ? `${canvasInfo.w}×${canvasInfo.h}` : 'no canvas')

// ------------------------------------------------------- 2. 대사 확장팩 집계
const stats = await G(() => window.__catStudioDialogues.dialogueStats())
ok('품종 12종 모두 대사 보유', stats.speciesCount === 12, `${stats.speciesCount}종`)
ok('품종당 4~5개 이상', stats.speciesPerSpeciesMin >= 24, `품종당 최소 ${stats.speciesPerSpeciesMin}개`)
ok('단계별 4개 이상', stats.speciesPerSpotMin >= 4, `단계별 최소 ${stats.speciesPerSpotMin}개`)
ok('품종 대사 중복 없음', stats.duplicateSpeciesLines === 0, `중복 ${stats.duplicateSpeciesLines}건`)
ok('전체 대사 수량', stats.total >= 300, `품종 ${stats.speciesLines} + 공통 ${stats.commonLines} + 피버 ${stats.feverLines} = ${stats.total}`)
ok('말풍선 길이 (한 줄에 들어감)', stats.maxLength <= 30, `최장 ${stats.maxLength}자`)

const variety = await G(() => {
  const { spotLine } = window.__catStudioDialogues
  const spots = ['enter', 'queue', 'seat', 'shoot', 'retouch', 'print']
  const ids = ['cheese', 'calico', 'russian', 'tuxedo', 'scottish', 'siamese', 'bengal', 'persian', 'norwegian', 'black', 'vip_crown', 'vip_shades']
  let minDistinct = 99
  let repeats = 0
  let speciesHits = 0
  let draws = 0
  for (const id of ids) {
    for (const spot of spots) {
      const seen = new Set()
      let prev = ''
      for (let i = 0; i < 40; i++) {
        const line = spotLine(id, spot)
        seen.add(line)
        if (line === prev) repeats++
        prev = line
        draws++
      }
      minDistinct = Math.min(minDistinct, seen.size)
    }
  }
  for (let i = 0; i < 200; i++) {
    const line = spotLine('cheese', 'shoot')
    draws++
    if (line) speciesHits++
  }
  return { minDistinct, repeats, speciesHits, draws }
})
ok('같은 품종·단계에서 4가지 이상 섞여 나옴', variety.minDistinct >= 4, `최소 ${variety.minDistinct}가지`)
ok('바로 앞 대사 반복 없음', variety.repeats === 0, `연속 중복 ${variety.repeats}건`)

// -------------------------------------------------------- 3. 이벤트 활성 조건
const gate = await G(() => {
  const g = window.__catStudio
  g.events.dismiss()
  const before = g.state.photos
  g.state.photos = 0
  g.events.timer = 0.01
  for (let i = 0; i < 5; i++) g.events.update(0.05)
  const early = { quiz: !!g.events.quiz, urgent: !!g.events.urgent, timer: g.events.timer }
  g.state.photos = 3
  g.events.timer = 0.01
  g.events.update(0.05)
  const late = { quiz: !!g.events.quiz, urgent: !!g.events.urgent }
  g.events.dismiss()
  g.state.photos = before
  return { early, late }
})
ok('첫 3장 전에는 이벤트가 열리지 않음', !gate.early.quiz && !gate.early.urgent, `timer ${gate.early.timer.toFixed(1)}초 유지`)
ok('3장 이후 이벤트 발생', gate.late.quiz || gate.late.urgent, gate.late.quiz ? '퀴즈' : '긴급')

const interval = await G(() => {
  const g = window.__catStudio
  const samples = []
  for (let i = 0; i < 40; i++) {
    g.events.timer = 0
    g.events.update(0.016)
    samples.push(g.events.timer)
    g.events.dismiss()
  }
  return { min: Math.min(...samples), max: Math.max(...samples) }
})
ok('이벤트 간격 45~75초', interval.min >= 44.9 && interval.max <= 75.1, `${interval.min.toFixed(1)}~${interval.max.toFixed(1)}초`)

// ------------------------------------------------------------------ 4. 퀴즈
await dismiss()
const quizStart = await G(() => {
  const g = window.__catStudio
  g.state.feverReady = Date.now() + 60000
  const before = { coins: g.state.coins, feverReady: g.state.feverReady, correct: g.events.correct }
  g.events.start('quiz')
  return {
    before,
    tap: g.tapValue,
    ask: g.events.quiz ? g.events.quiz.q.ask : '',
    kind: g.events.quiz ? g.events.quiz.q.kind : '',
    answer: g.events.quiz ? g.events.quiz.q.answer : -1,
    options: g.events.quiz ? g.events.quiz.q.options.length : 0,
  }
})
await page.waitForSelector('[data-testid=event-quiz]', { timeout: 3000 })
const askText = await page.locator('[data-testid=quiz-ask]').innerText()
ok('퀴즈 팝업 표시', !!quizStart.ask && askText.trim() === quizStart.ask.trim(), quizStart.ask)
ok('O/X 또는 3지선다 구성', quizStart.options === 2 || quizStart.options === 3, `${quizStart.kind} · 선택지 ${quizStart.options}개`)

const modalBox = await page.locator('.evt-card').boundingBox()
ok('모바일 화면 안에 들어옴', !!modalBox && modalBox.x >= 0 && modalBox.y >= 0 && modalBox.x + modalBox.width <= 390 && modalBox.y + modalBox.height <= 780,
  modalBox ? `${Math.round(modalBox.width)}×${Math.round(modalBox.height)} @ ${Math.round(modalBox.x)},${Math.round(modalBox.y)}` : 'no box')

await page.locator(`[data-testid=quiz-opt-${quizStart.answer}]`).click()
await page.waitForSelector('[data-testid=quiz-result]', { timeout: 3000 })
const rightText = await page.locator('[data-testid=quiz-result]').innerText()
const afterRight = await snapshot()
const gained = afterRight.coins - quizStart.before.coins
ok('정답 판정 · 칭찬 문구', rightText.includes('정답'), rightText.split('\n')[0])
ok('정답 보너스 = 단가 × 8~12', gained >= quizStart.tap * 8 && gained <= quizStart.tap * 12, `+${gained} (단가 ${quizStart.tap})`)
ok('피버 쿨다운 단축', afterRight.feverReady <= quizStart.before.feverReady - 7900,
  `${Math.round((quizStart.before.feverReady - afterRight.feverReady) / 1000)}초 단축`)
ok('정답 기록 누적', afterRight.correct === quizStart.before.correct + 1 && afterRight.savedQuiz.correct >= 1,
  `이벤트 ${afterRight.correct}회 · 저장 ${afterRight.savedQuiz.correct}회`)
await page.locator('[data-testid=quiz-next]').click()
await page.waitForSelector('[data-testid=event-quiz]', { state: 'detached', timeout: 4000 })
ok('결과 확인 후 닫힘', !(await snapshot()).quizOpen)

const wrongStart = await G(() => {
  const g = window.__catStudio
  const before = { coins: g.state.coins, wrong: g.events.wrong }
  g.events.start('quiz')
  const q = g.events.quiz.q
  return { before, ask: q.ask, wrongIndex: q.options.findIndex((_, i) => i !== q.answer), tip: q.tip, note: q.note }
})
await page.waitForSelector('[data-testid=event-quiz]', { timeout: 3000 })
await page.locator(`[data-testid=quiz-opt-${wrongStart.wrongIndex}]`).click()
await page.waitForSelector('[data-testid=quiz-result]', { timeout: 3000 })
const wrongText = await page.locator('[data-testid=quiz-result]').innerText()
const afterWrong = await snapshot()
const consolation = afterWrong.coins - wrongStart.before.coins
ok('오답 판정 · 위로 문구', wrongText.includes('아깝'), wrongText.split('\n')[0])
ok('오답 위로 코인 = 단가 × 2', consolation === quizStart.tap * 2, `+${consolation} (단가 ${quizStart.tap})`)
ok('여권 규정 팁 표시', wrongText.includes(wrongStart.tip.slice(0, 12)), wrongStart.tip.slice(0, 24) + '…')
ok('연화사진관 현장 팁 표시', wrongText.includes(wrongStart.note.slice(0, 8)), wrongStart.note.slice(0, 18) + '…')
ok('오답 기록 누적', afterWrong.wrong === wrongStart.before.wrong + 1)
ok('오답 결과 카드에도 연화사진관 규격 가이드 링크', (await page.locator('[data-testid=quiz-result] [data-testid=funnel-quiz]').count()) === 1,
  await page.locator('[data-testid=funnel-quiz]').getAttribute('href'))
await page.locator('[data-testid=quiz-next]').click()
await page.waitForSelector('[data-testid=event-quiz]', { state: 'detached', timeout: 4000 })

const timeout = await G(() => {
  const g = window.__catStudio
  const before = g.state.coins
  g.events.start('quiz')
  g.events.update(26)
  return { open: !!g.events.quiz, coins: g.state.coins - before }
})
ok('퀴즈 25초 방치 시 자동 종료', !timeout.open && timeout.coins === 0, `코인 변화 ${timeout.coins}`)

// ------------------------------------------------------------- 5. 긴급 손님
const urgentStart = await G(() => {
  const g = window.__catStudio
  g.events.dismiss()
  g.state.feverReady = Date.now() + 60000
  const before = { coins: g.state.coins, feverReady: g.state.feverReady, done: g.events.urgentDone }
  g.events.start('urgent')
  const u = g.events.urgent
  return { before, tap: g.tapValue, taps: u.order.taps, seconds: u.order.seconds, call: u.order.call, min: u.order.rewardMin, max: u.order.rewardMax, msLeft: u.msLeft }
})
await page.waitForSelector('[data-testid=event-urgent]', { timeout: 3000 })
const callText = await page.locator('[data-testid=urgent-call]').innerText()
ok('긴급 손님 이벤트 표시', callText.trim() === urgentStart.call.trim(), urgentStart.call)
ok('제한 시간 10초', urgentStart.seconds === 10 && urgentStart.msLeft === 10000, `${urgentStart.seconds}초`)
const timerA = await page.locator('[data-testid=urgent-timer]').innerText()
await page.waitForTimeout(500)
const timerB = await page.locator('[data-testid=urgent-timer]').innerText()
ok('카운트다운 동작', parseFloat(timerA) > parseFloat(timerB), `${timerA} → ${timerB}`)

for (let i = 0; i < urgentStart.taps; i++) await page.locator('[data-testid=urgent-tap]').click()
await page.waitForSelector('[data-testid=urgent-result]', { timeout: 3000 })
const urgentText = await page.locator('[data-testid=urgent-result]').innerText()
const afterUrgent = await snapshot()
const bonus = afterUrgent.coins - urgentStart.before.coins
ok('긴급 성공 판정', urgentText.includes('해냈다'), urgentText.split('\n')[0])
ok('긴급 대박 보너스 = 단가 × 14~24', bonus >= urgentStart.tap * urgentStart.min && bonus <= urgentStart.tap * urgentStart.max, `+${bonus} (단가 ${urgentStart.tap})`)
ok('긴급 성공 시 피버 단축', afterUrgent.feverReady <= urgentStart.before.feverReady - 14900,
  `${Math.round((urgentStart.before.feverReady - afterUrgent.feverReady) / 1000)}초 단축`)
ok('긴급 응대 기록 누적', afterUrgent.urgentDone === urgentStart.before.done + 1)
const urgentFunnel = page.locator('[data-testid=urgent-result] [data-testid=funnel-urgent]')
ok('긴급 완료 카드에 연화사진관 규격 가이드 링크', (await urgentFunnel.count()) === 1, await urgentFunnel.getAttribute('href'))
await page.waitForTimeout(3400)
ok('링크를 위해 결과 카드는 6초 동안 머문다', (await snapshot()).urgentOpen)
await page.waitForTimeout(3000)
ok('성공 결과는 잠시 뒤 자동으로 닫힘', !(await snapshot()).urgentOpen)

const failCase = await G(() => {
  const g = window.__catStudio
  g.events.start('urgent')
  const u = g.events.urgent
  g.events.tapUrgent()
  g.events.update(11)
  return { ok: u.result ? u.result.ok : null, taps: u.result ? u.result.taps : -1, coins: g.state.coins }
})
const afterFail = await snapshot()
ok('시간 초과 시 실패 처리', failCase.ok === false && failCase.taps === 1, `${failCase.taps}회 두드림`)
ok('실패에는 보너스 없음', afterFail.correct === afterRight.correct && afterFail.wrong === afterWrong.wrong, '코인 변화 없음')
await page.waitForTimeout(6300)
await dismiss()

// --------------------------------------------------------- 6. 인게임 말풍선
const shot = await G(() => {
  const g = window.__catStudio
  const D = window.__catStudioDialogues
  for (const c of g.cats) c.bubble = null
  let cat = g.cats.find((c) => c.phase === 'sit' || c.phase === 'toSeat')
  if (!cat) {
    cat = g.cats[0]
    cat.phase = 'sit'
    cat.path = []
    cat.x = 303
    cat.y = 326
  }
  g.takePhoto(cat, 1)
  const text = cat.bubble ? cat.bubble.text : ''
  const pool = [...(D.SPECIES_LINES[cat.sp.id]?.shoot ?? []), ...D.COMMON_LINES.shoot]
  return { id: cat.sp.id, text, inPool: pool.includes(text), fromOld: cat.sp.requests.includes(text) }
})
ok('촬영 말풍선이 품종별 대사', !!shot.text && shot.inPool && !shot.fromOld, `${shot.id} · ${shot.text}`)

await G(() => { for (const c of window.__catStudio.cats) c.bubble = null })
await page.waitForFunction(() => window.__catStudio.cats.some((c) => c.phase === 'retouch' && c.bubble), null, { timeout: 8000 })
const retouch = await G(() => {
  const D = window.__catStudioDialogues
  const c = window.__catStudio.cats.find((x) => x.phase === 'retouch')
  const text = c.bubble ? c.bubble.text : ''
  const pool = [...(D.SPECIES_LINES[c.sp.id]?.retouch ?? []), ...D.COMMON_LINES.retouch]
  return { id: c.sp.id, text, inPool: pool.includes(text), fromOld: c.sp.requests.includes(text) }
})
ok('보정 단계 말풍선', !!retouch.text && retouch.inPool && !retouch.fromOld, `${retouch.id} · ${retouch.text}`)

await G(() => { for (const c of window.__catStudio.cats) c.bubble = null })
await page.waitForFunction(() => window.__catStudio.cats.some((c) => c.phase === 'print' && c.bubble), null, { timeout: 9000 })
const printLine = await G(() => {
  const D = window.__catStudioDialogues
  const c = window.__catStudio.cats.find((x) => x.phase === 'print')
  const text = c.bubble ? c.bubble.text : ''
  const pool = [...(D.SPECIES_LINES[c.sp.id]?.print ?? []), ...D.COMMON_LINES.print]
  return { id: c.sp.id, text, inPool: pool.includes(text), fromOld: c.sp.requests.includes(text) }
})
ok('인화 단계 말풍선', !!printLine.text && printLine.inPool && !printLine.fromOld, `${printLine.id} · ${printLine.text}`)

const stageLines = await G(() => {
  const { spotLine } = window.__catStudioDialogues
  const ids = ['cheese', 'calico', 'russian', 'tuxedo', 'scottish', 'siamese', 'bengal', 'persian', 'norwegian', 'black', 'vip_crown', 'vip_shades']
  const spots = ['enter', 'queue', 'seat', 'shoot', 'retouch', 'print']
  const empty = []
  const tooLong = []
  for (const id of ids) for (const spot of spots) {
    const line = spotLine(id, spot)
    if (!line) empty.push(`${id}:${spot}`)
    if (line.length > 30) tooLong.push(line)
  }
  return { empty, tooLong }
})
ok('모든 품종·단계에 대사가 있음', stageLines.empty.length === 0, stageLines.empty.join(',') || '전부 채워짐')
ok('말풍선이 30자 이하', stageLines.tooLong.length === 0, stageLines.tooLong[0] || 'ok')

// -------------------------------------------------------- 7. 저장 · 기록 표시
await page.evaluate(() => window.__catStudio.saveNow())
await page.reload()
await page.waitForFunction(() => !!(window.__catStudio && window.__catStudioDialogues), null, { timeout: 15000 })
await page.waitForTimeout(400)
const restored = await snapshot()
ok('새로고침 뒤 퀴즈 기록 유지', restored.correct >= 1 && restored.wrong >= 1 && restored.urgentDone >= 1,
  `정답 ${restored.correct} · 오답 ${restored.wrong} · 긴급 ${restored.urgentDone}`)

await page.locator('[data-testid=dock-branch]').click()
await page.waitForTimeout(300)
const record1 = await page.locator('[data-testid=quiz-record]').innerText()
const record2 = await page.locator('[data-testid=urgent-record]').innerText()
ok('설정 화면에 퀴즈 전적 표시', /\d+ \/ \d+ 정답/.test(record1), record1)
ok('설정 화면에 긴급 응대 기록 표시', /\d+건/.test(record2), record2)
await page.locator('.sheet-head .icon-btn').click()

// --------------------------------------------------------------- 8. 무오류
ok('콘솔/페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))

const pass = results.filter((r) => r.pass).length
console.log(`\n${pass}/${results.length} 통과`)
await browser.close()
server.close()
process.exit(pass === results.length ? 0 : 1)
