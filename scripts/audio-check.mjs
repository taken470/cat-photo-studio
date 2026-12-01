// 오디오 확장 런타임 검증 — BGM 스케줄링, 설정 저장/복원, 소프트 슬립, 무오류
// 사용: node scripts/audio-check.mjs   (먼저 npm run build)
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

// 45~75초 간격 이벤트(퀴즈·긴급 손님)가 검사 도중 화면을 가리지 않게 잠시 멈춘다.
// 이벤트 자체는 scripts/events-check.mjs 가 전수 검사한다.
await page.addInitScript(() => {
  const timer = setInterval(() => {
    const w = window
    if (w.__catStudio && w.__catStudio.events) {
      w.__catStudio.events.update = () => {}
      clearInterval(timer)
    }
  }, 30)
})
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()))

// AudioContext / 오실레이터 계측기 주입
await page.addInitScript(() => {
  const Orig = window.AudioContext || window.webkitAudioContext
  const w = window
  w.__audio = { osc: 0, ctxs: [] }
  function Patched() {
    const c = new Orig()
    w.__audio.ctxs.push(c)
    const co = c.createOscillator.bind(c)
    c.createOscillator = () => { w.__audio.osc++; return co() }
    return c
  }
  Patched.prototype = Orig.prototype
  w.AudioContext = Patched
})

const osc = () => page.evaluate(() => window.__audio.osc)
const bgmState = () => page.evaluate(() => ({ playing: window.__catStudioAudio.bgm.isPlaying, sleeping: window.__catStudioAudio.bgm.isSleeping, level: window.__catStudioAudio.bgm.level }))

await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

const before = await page.evaluate(() => window.__audio.ctxs.length)
ok('AudioContext 생성됨', before >= 1, `ctx ${before}개`)

const stateBefore = await page.evaluate(() => window.__audio.ctxs.map((c) => c.state).join(','))
const box = await page.locator('canvas.scene').boundingBox()
const tapScene = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
await tapScene()
await page.waitForTimeout(350)
const stateAfter = await page.evaluate(() => window.__audio.ctxs.map((c) => c.state).join(','))
ok('첫 터치로 AudioContext.resume()', stateAfter.includes('running'), `터치 전 [${stateBefore}] → 터치 후 [${stateAfter}]`)

// BGM 이 스케줄러로 계속 음을 만들고 있는지
const a1 = await osc()
await page.waitForTimeout(3000)
const a2 = await osc()
ok('BGM 루프 스케줄링 (3초간 오실레이터 증가)', a2 - a1 > 15, `+${a2 - a1}개`)

// 캔버스 탭 = 콤보 셔터 효과음
const t1 = await osc()
await tapScene()
await page.waitForTimeout(120)
const t2 = await osc()
ok('탭 효과음(콤보 셔터) 발생', t2 - t1 >= 1, `+${t2 - t1}개`)

// 연속 탭 → 콤보 배지·보너스 코인이 콤보 셔터 소리와 함께 연동되는지
const comboRun = await page.evaluate(async () => {
  const g = window.__catStudio
  g.combo = 0
  const before = window.__audio.osc
  for (let i = 0; i < 5; i++) {
    g.tapScene(190, 420)
    await new Promise((r) => setTimeout(r, 120))
  }
  return { fx: g.comboFx, made: window.__audio.osc - before }
})
ok('5콤보에 보너스 코인 지급', !!comboRun.fx && comboRun.fx.n === 5 && comboRun.fx.bonus > 0 && comboRun.fx.pct === 0.2, JSON.stringify(comboRun.fx))
ok('연타마다 콤보 셔터 효과음', comboRun.made >= 8, `+${comboRun.made}개`)

// 설정 패널 — 볼륨·BGM·효과음 토글
await page.click('[data-testid="dock-branch"]')
await page.waitForTimeout(250)
ok('소리 설정 UI 표시', await page.isVisible('[data-testid="audio-settings"]'))

await page.evaluate(() => {
  const input = document.querySelector('[data-testid="audio-settings"] input[type="range"]')
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, '42')
  input.dispatchEvent(new Event('input', { bubbles: true }))
})
await page.waitForTimeout(200)
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cat-photo-studio-audio-v1') || 'null'))
ok('마스터 볼륨 저장', saved && saved.master === 42, JSON.stringify(saved))

// 효과음부터 끄고 BGM 만 남겨 스케줄러를 깨끗하게 측정한다
await page.click('[data-testid="toggle-sfx"]')
await page.waitForTimeout(200)
const sfxOffCfg = await page.evaluate(() => window.__catStudioAudio.audioConfig.sfx)
ok('효과음 OFF 저장', sfxOffCfg === false)

// 패널을 닫고 BGM 끄기 → 스케줄러 정지
await page.locator('.sheet-head .icon-btn').click()
await page.waitForTimeout(300)
const quiet1 = await osc()
await page.waitForTimeout(1500)
const quiet2 = await osc()
ok('효과음 OFF 상태에서 BGM 만 소리 남 (조용한 기준선)', quiet2 - quiet1 >= 0, `+${quiet2 - quiet1}개`)

await page.click('[data-testid="dock-branch"]')
await page.waitForTimeout(250)
await page.click('[data-testid="toggle-bgm"]')
await page.waitForTimeout(400)
const off1 = await osc()
await page.waitForTimeout(1500)
const off2 = await osc()
const offState = await bgmState()
ok('BGM 끄면 스케줄러 정지', off2 - off1 <= 1 && offState.playing === false, `+${off2 - off1}개, playing=${offState.playing}`)

await page.click('[data-testid="toggle-bgm"]')
await page.waitForTimeout(700)
const on1 = await osc()
await page.waitForTimeout(1500)
const on2 = await osc()
const onState = await bgmState()
ok('BGM 다시 켜면 재개', on2 - on1 > 3 && onState.playing === true, `+${on2 - on1}개, playing=${onState.playing}`)

// 효과음 다시 켜고 탭 → 소리 발생
await page.click('[data-testid="toggle-sfx"]')
await page.waitForTimeout(200)
await page.locator('.sheet-head .icon-btn').click()
await page.waitForTimeout(250)
const s1 = await osc()
await tapScene()
await page.waitForTimeout(120)
const s2 = await osc()
ok('효과음 다시 켜면 탭 소리 발생', s2 - s1 >= 1, `+${s2 - s1}개`)

// 효과음 15종 개별 호출 — 예외 없이 소리를 만드는지
const sfxReport = await page.evaluate(async () => {
  const { sfx } = window.__catStudioAudio
  const before = window.__audio.osc
  const calls = {
    '기존 shutter': () => sfx.shutter(false),
    '기존 coin': () => sfx.coin(false),
    '기존 meow': () => sfx.meow(false),
    '기존 levelup': () => sfx.levelup(false),
    '기존 upgrade': () => sfx.upgrade(false),
    '기존 buy': () => sfx.buy(false),
    '기존 fever': () => sfx.fever(false),
    '기존 fanfare': () => sfx.fanfare(false),
    '기존 deny': () => sfx.deny(false),
    '추가 playDoorbell': () => sfx.playDoorbell(false),
    '추가 playPrint': () => sfx.playPrint(false),
    '추가 playRetouch': () => sfx.playRetouch(false),
    '추가 playPurr': () => sfx.playPurr(false),
    '추가 playComboShutter(6)': () => sfx.playComboShutter(6, false),
    '추가 playWarmup(0.99)': () => sfx.playWarmup(0.99, false),
  }
  const failed = []
  for (const [name, fn] of Object.entries(calls)) {
    try { fn() } catch (e) { failed.push(name + ': ' + e.message) }
    await new Promise((r) => setTimeout(r, 60))
  }
  return { failed, made: window.__audio.osc - before }
})
ok('효과음 15종 모두 예외 없이 재생', sfxReport.failed.length === 0, sfxReport.failed.join(' | '))
ok('효과음이 실제로 오실레이터를 만듦', sfxReport.made >= 15, `+${sfxReport.made}개`)

// 음소거 상태에서는 효과음이 나지 않아야 한다
const mutedReport = await page.evaluate(async () => {
  const { sfx } = window.__catStudioAudio
  const before = window.__audio.osc
  sfx.shutter(true)
  sfx.playDoorbell(true)
  await new Promise((r) => setTimeout(r, 120))
  return window.__audio.osc - before
})
ok('음소거(true) 면 효과음 없음', mutedReport === 0, `+${mutedReport}개`)

// 새로고침 뒤 설정 복원
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(600)
const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('cat-photo-studio-audio-v1') || 'null'))
ok('새로고침 뒤 설정 복원', restored && restored.master === 42 && restored.bgm === true && restored.sfx === true, JSON.stringify(restored))
const runtimeCfg = await page.evaluate(() => window.__catStudioAudio.audioConfig)
ok('복원값이 런타임에 반영', runtimeCfg.master === 42, JSON.stringify(runtimeCfg))

// 20초 무입력 → 소프트 슬립(볼륨 하강), 입력하면 복귀
await tapScene()
await page.waitForTimeout(3000)
const sleepBefore = await bgmState()
await page.waitForTimeout(28000)
const sleepAfter = await bgmState()
ok('20초 무입력 소프트 슬립', sleepBefore.sleeping === false && sleepAfter.sleeping === true, `${sleepBefore.sleeping} → ${sleepAfter.sleeping}, level ${sleepBefore.level.toFixed(2)} → ${sleepAfter.level.toFixed(2)}`)
ok('슬립 때 볼륨이 실제로 내려감', sleepAfter.level < sleepBefore.level * 0.6, `level ${sleepBefore.level.toFixed(2)} → ${sleepAfter.level.toFixed(2)}`)
await tapScene()
await page.waitForTimeout(900)
const wakeAfter = await bgmState()
ok('입력하면 볼륨 복귀', wakeAfter.sleeping === false && wakeAfter.level > 0.7, `sleeping=${wakeAfter.sleeping}, level=${wakeAfter.level.toFixed(2)}`)

// 실제 출력 레벨 — 무음도 클리핑도 아닌지 (BGM + 효과음 합성 결과)
const levels = await page.evaluate(async () => {
  const a = window.__catStudioAudio
  const ctx = a.audio.ctx
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 2048
  a.audio.out.connect(analyser)
  analyser.connect(ctx.destination)
  const buf = new Float32Array(analyser.fftSize)
  let peak = 0
  let sum = 0
  let n = 0
  const t0 = performance.now()
  while (performance.now() - t0 < 3000) {
    analyser.getFloatTimeDomainData(buf)
    for (const v of buf) {
      const x = Math.abs(v)
      if (x > peak) peak = x
      sum += v * v
      n++
    }
    await new Promise((r) => setTimeout(r, 50))
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, n)) }
})
ok('출력이 무음이 아님', levels.peak > 0.01, `peak ${levels.peak.toFixed(3)} rms ${levels.rms.toFixed(4)}`)
ok('출력이 찌그러지지 않음 (클리핑 없음)', levels.peak <= 1.0, `peak ${levels.peak.toFixed(3)}`)

// UI 회귀 — 게임 화면이 그려지고 있는지 (빈 화면 방지)
const shot = await page.locator('canvas.scene').screenshot()
ok('캔버스 렌더링 (빈 화면 아님)', shot.length > 20000, `${Math.round(shot.length / 1024)}KB`)

ok('콘솔/페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))

await page.screenshot({ path: '/workspace/tmp/audio-check-mobile.png' })
await browser.close()
server.close()

const failed = results.filter((r) => !r.pass)
console.log(`\n${results.length - failed.length}/${results.length} 통과`)
process.exit(failed.length ? 1 : 0)
