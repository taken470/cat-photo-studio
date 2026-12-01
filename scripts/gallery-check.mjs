// 고양이 폴라로이드 사진첩(D) 검증 — npm run build && node scripts/gallery-check.mjs [스크린샷폴더]
// 390×844 모바일 뷰포트에서 실제 UI를 눌러 16장 한도·잠금·삭제·저장·재접속을 확인하고 스크린샷을 남긴다.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'

const dist = new URL('../dist/', import.meta.url).pathname
const out = process.argv[2] || '/workspace/tmp/gallery-patch'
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
await new Promise((r) => server.listen(4177, '127.0.0.1', r))
const url = 'http://127.0.0.1:4177/'

const results = []
const ok = (name, cond, extra = '') => {
  results.push({ name, pass: !!cond, extra })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`)
}

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ko-KR',
})
const page = await ctx.newPage()
const errors = []
const outside = []
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()))
page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:4177') && !r.url().startsWith('data:')) outside.push(r.url()) })

await page.addInitScript(() => {
  try {
    if (!sessionStorage.getItem('gal-check')) {
      localStorage.clear()
      sessionStorage.setItem('gal-check', '1')
    }
  } catch {}
})
await page.goto(url)
await page.waitForFunction(() => !!(window.__catStudio && window.__catStudioGallery), null, { timeout: 15000 })
await page.waitForTimeout(600)

const G = (fn, arg) => page.evaluate(fn, arg)
const state = () => G(() => {
  const g = window.__catStudioGallery
  return {
    count: g.photos.length,
    total: g.total,
    locked: g.lockedCount,
    ids: g.photos.map((p) => p.id),
    lastNote: g.photos[0]?.note ?? '',
    stored: (() => {
      try { return JSON.parse(localStorage.getItem('cat-photo-studio-gallery-v1') || 'null') } catch { return null }
    })(),
  }
})

// ------------------------------------------------------------ 1. 기본 렌더링
const canvasInfo = await G(() => {
  const c = document.querySelector('canvas.scene')
  if (!c) return null
  const ctx = c.getContext('2d')
  const d = ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data
  return { w: c.width, h: c.height, px: [d[0], d[1], d[2], d[3]] }
})
ok('게임 캔버스 렌더링 (빈 화면 아님)', !!canvasInfo && canvasInfo.w > 0 && canvasInfo.px[3] > 0, canvasInfo ? `${canvasInfo.w}×${canvasInfo.h} center rgba(${canvasInfo.px.join(',')})` : 'no canvas')

// ------------------------------------------------------ 2. 도감 시트 · 빈 사진첩
await page.getByTestId('dock-dex').click()
await page.getByTestId('tab-album').click()
await page.waitForTimeout(300)
ok('도감 탭 안에 사진첩 서브탭이 열린다', await page.getByTestId('tab-album').getAttribute('aria-selected') === 'true')
ok('빈 사진첩 안내가 보인다', await page.getByTestId('album-empty').isVisible())
ok('사진첩 제목이 바뀐다', (await page.locator('.sheet-head h2').innerText()).includes('폴라로이드'))
await page.locator('.sheet').screenshot({ path: join(out, 'check-1-empty.png') })

// --------------------------------------------- 3. 실제 촬영 → 자동 저장 (새 손님)
const shot1 = await G(() => {
  const g = window.__catStudio
  g.state.tutorial = { ...g.state.tutorial, welcome: true }
  const sitting = g.cats.find((c) => c.phase === 'sit')
  if (!sitting) return { error: 'no sitting cat' }
  const before = window.__catStudioGallery.photos.length
  g.takePhoto(sitting)
  const gal = window.__catStudioGallery
  const p = gal.photos[0]
  return {
    before,
    after: gal.photos.length,
    sp: p?.sp,
    catSp: sitting.sp.id,
    zone: p?.zoneLv,
    stateZone: g.state.zoneLv,
    note: p?.note,
    firstMeet: p?.firstMeet,
    at: p?.at,
    photos: g.state.photos,
  }
})
ok('촬영하면 사진첩에 자동으로 담긴다', shot1.after === shot1.before + 1, `+${(shot1.after ?? 0) - (shot1.before ?? 0)}`)
ok('품종이 촬영한 손님과 같다', shot1.sp === shot1.catSp, `${shot1.sp} / ${shot1.catSp}`)
ok('포토존 단계가 저장된다', shot1.zone === shot1.stateZone, `zoneLv ${shot1.zone}`)
ok('한 줄 코멘트가 생성된다', !!shot1.note && shot1.note.length > 4, shot1.note)
ok('새 손님 컷은 firstMeet으로 기록된다', shot1.firstMeet === true)

// ------------------------------------------------ 4. 소품(액세서리) 기록
const accShot = await G(() => {
  const g = window.__catStudio
  const gal = window.__catStudioGallery
  const target = g.cats.find((c) => c.phase === 'sit') || g.cats.find((c) => c.phase === 'queue') || g.cats[0]
  if (!target) return { error: 'no cat' }
  // costumes 팩이 적용된 트리에서는 cat.accessory, 아니면 acc — 둘 다 읽는지 확인
  target.accessory = 'santaHat'
  g.takePhoto(target)
  const p = gal.photos[0]
  return { acc: p?.acc, note: p?.note, count: gal.photos.length }
})
ok('착용 소품이 사진에 기록된다', accShot.acc === 'santaHat', String(accShot.acc))
ok('소품 컷 코멘트가 소품을 언급한다', /산타|모자|방울/.test(accShot.note || ''), accShot.note)

// ---------------------------------------------------- 5. 평범한 컷은 간격 제한
const throttle = await G(() => {
  const gal = window.__catStudioGallery
  const T = Date.now()
  const plain = (at) => ({ sp: 'cheese', acc: null, zoneLv: 0, lightLv: 0, decorLv: 0, kind: 'shutter', at })
  gal.capture(plain(T), { force: true })
  const gap = gal.capture(plain(T + 5000))
  const later = gal.capture(plain(T + 31000))
  return { gap: !!gap, later: !!later }
})
ok('평범한 컷은 30초 간격으로만 자동 저장', throttle.gap === false && throttle.later === true, `5초 뒤 ${throttle.gap ? '저장됨' : '건너뜀'} / 31초 뒤 ${throttle.later ? '저장됨' : '건너뜀'}`)

// ------------------------------------------------------- 6. 수동 '지금 컷 담기'
const manualSame = await G(() => {
  const gal = window.__catStudioGallery
  const before = gal.photos.length
  const a = gal.saveLast()
  const b = gal.saveLast()
  return { before, after: gal.photos.length, same: !!a && !!b && a.id === b.id }
})
ok('이미 담은 컷은 수동 저장으로 또 담기지 않는다', manualSame.after === manualSame.before && manualSame.same, `${manualSame.before} → ${manualSame.after}`)
// 새 컷이 찍힌 직후를 흉내 내 버튼으로 한 장 더 담는다
await G(() => {
  const gal = window.__catStudioGallery
  gal.lastShot = { sp: 'calico', acc: 'ribbon', zoneLv: 1, lightLv: 1, decorLv: 1, branchLv: 0, kind: 'shutter', at: Date.now() + 123 }
})
const beforeBtn = (await state()).count
await page.getByTestId('album-save-last').click()
await page.waitForTimeout(250)
const afterBtn = (await state()).count
ok("'지금 컷 담기' 버튼으로 한 장이 늘어난다", afterBtn === beforeBtn + 1, `${beforeBtn} → ${afterBtn}`)

// ------------------------------------------------------------ 7. 16장 한도 · 교체
const fill = await G(() => {
  const gal = window.__catStudioGallery
  const base = Date.now()
  const sps = ['cheese', 'calico', 'russian', 'tuxedo', 'scottish', 'siamese', 'bengal', 'persian', 'norwegian', 'black', 'vip_crown', 'vip_shades']
  let i = 0
  while (gal.photos.length < 16) {
    gal.capture({ sp: sps[i % sps.length], acc: null, zoneLv: i % 3, lightLv: i % 3, decorLv: i % 3, kind: 'shutter', at: base - i * 1000 }, { force: true })
    i++
  }
  // 가장 오래된 컷 하나를 잠그고, 그다음으로 오래된(=잠기지 않은) 컷이 교체되는지 본다
  const oldest = gal.photos[gal.photos.length - 1]
  gal.toggleLock(oldest.id)
  const lockedId = oldest.id
  const openOldest = [...gal.photos].reverse().find((p) => !p.locked)
  const replacedId = openOldest.id
  gal.capture({ sp: 'bengal', acc: 'scarf', zoneLv: 2, lightLv: 2, decorLv: 2, kind: 'shutter', at: base + 1000 }, { force: true })
  return {
    count: gal.photos.length,
    newest: gal.photos[0].sp,
    lockedKept: gal.photos.some((p) => p.id === lockedId),
    replacedGone: !gal.photos.some((p) => p.id === replacedId),
    replacedId,
  }
})
ok('16장을 넘지 않는다', fill.count === 16, `${fill.count}장`)
ok('가장 오래된(잠그지 않은) 컷이 새 컷으로 교체된다', fill.replacedGone && fill.newest === 'bengal')
ok('잠근 컷은 교체되지 않는다', fill.lockedKept)

// -------------------------------------------------------- 8. 모두 잠그면 더 안 담김
const allLocked = await G(() => {
  const gal = window.__catStudioGallery
  for (const p of gal.photos) if (!p.locked) gal.toggleLock(p.id)
  const before = gal.photos.length
  const entry = gal.capture({ sp: 'cheese', acc: 'santaHat', zoneLv: 0, kind: 'shutter', at: Date.now() + 5000 }, { force: true })
  return { before, after: gal.photos.length, returned: !!entry, allLocked: gal.allLocked }
})
ok('전부 잠겨 있으면 새 컷을 담지 않는다', allLocked.after === 16 && allLocked.returned === false && allLocked.allLocked)
// 다음 단계를 위해 잠금 해제
await G(() => { for (const p of window.__catStudioGallery.photos) p.locked = false; window.__catStudioGallery.photos[3].locked = true })
await G(() => window.__catStudioGallery.capture({ sp: 'cheese', acc: null, zoneLv: 0, kind: 'shutter', at: Date.now() + 9000 }, { force: true }))

// ------------------------------------------------------------ 9. 큰 화면에서 잠금/삭제
await G(() => { window.__catStudioGallery.photos[0].locked = false })
await page.waitForTimeout(400)
const firstCard = page.locator('.pol-card').first()
await firstCard.click()
await page.waitForTimeout(400)
ok('폴라로이드를 누르면 크게 보기가 열린다', await page.getByTestId('photo-view').isVisible())
ok('크게 보기에 코멘트가 보인다', ((await page.getByTestId('photo-note').innerText()) || '').length > 4)
await page.screenshot({ path: join(out, 'check-2-view.png') })

await page.getByTestId('photo-lock').click()
await page.waitForTimeout(200)
const lockedNow = await G(() => window.__catStudioGallery.photos[0].locked)
ok('크게 보기에서 잠글 수 있다', lockedNow === true)
ok('잠금 배지가 카드에 표시된다', await page.getByTestId('album-lock-badge').first().isVisible())
await page.locator('.pol-canvas.big').screenshot({ path: join(out, 'check-3-polaroid.png') })

const beforeDel = (await state()).count
await page.getByTestId('photo-delete').click()
await page.waitForTimeout(150)
ok('삭제는 한 번 더 확인한다', await page.getByTestId('photo-delete-confirm').isVisible())
await page.getByTestId('photo-delete-confirm').click()
await page.waitForTimeout(300)
const afterDel = await state()
ok('확인하면 실제로 지워진다', afterDel.count === beforeDel - 1, `${beforeDel} → ${afterDel.count}`)
ok('지운 사진은 저장소에서도 사라진다', afterDel.stored.photos.length === afterDel.count)
ok('삭제 후 크게 보기가 닫힌다', !(await page.getByTestId('photo-view').isVisible().catch(() => false)))

// ------------------------------------------------------ 10. 앨범 화면 스크린샷
await page.waitForTimeout(300)
await page.locator('.sheet').screenshot({ path: join(out, 'check-4-album.png') })
await page.screenshot({ path: join(out, 'check-5-app.png') })

// ------------------------------------------------------------- 11. 새로고침 유지
const beforeReload = await state()
await page.reload()
await page.waitForFunction(() => !!(window.__catStudioGallery), null, { timeout: 15000 })
await page.waitForTimeout(400)
const afterReload = await state()
ok('새로고침해도 사진첩이 남는다', afterReload.count === beforeReload.count, `${beforeReload.count} → ${afterReload.count}`)
ok('잠금 상태도 함께 남는다', afterReload.locked === beforeReload.locked, `${afterReload.locked}장 잠김`)
await page.getByTestId('dock-dex').click()
await page.getByTestId('tab-album').click()
await page.waitForTimeout(400)
ok('새로고침 후에도 카드가 그려진다', (await page.locator('.pol-card').count()) === afterReload.count)

// ------------------------------------------------------- 12. 사진관 초기화 연동
const afterReset = await G(() => {
  window.__catStudio.reset()
  return { count: window.__catStudioGallery.photos.length, stored: localStorage.getItem('cat-photo-studio-gallery-v1') }
})
ok('사진관 초기화를 하면 사진첩도 비워진다', afterReset.count === 0 && /"photos":\[\]/.test(afterReset.stored || ''))

// ------------------------------------------------------------- 13. 외부 자원 0
ok('외부 이미지·파일 요청 0건', outside.length === 0, outside.slice(0, 3).join(', '))
const imgCount = await G(() => document.querySelectorAll('img').length)
ok('화면에 <img> 요소 0개 (모두 벡터)', imgCount === 0, `img ${imgCount}개`)
ok('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))

const passed = results.filter((r) => r.pass).length
console.log(`\n${passed}/${results.length} 통과`)
await browser.close()
server.close()
process.exit(passed === results.length ? 0 : 1)
