import { chromium } from 'playwright'

const url = process.argv[2]
const prefix = process.argv[3] || '/workspace/tmp/check'
const live = process.argv[4] === 'live'

const results = []
const errors = []
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra })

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

// 45~75초 간격 이벤트(퀴즈·긴급 손님)가 검사 도중 화면을 가리지 않게 잠시 멈춘다.
// 이벤트 자체는 scripts/events-check.mjs 가 전수 검사한다.
await page.addInitScript(() => {
  const timer = setInterval(() => {
    const w = window
    if (w.__catStudio && w.__catStudio.events) {
      w.__catStudio.events.update = () => {}
      // 토스트는 2개만 남으므로, 알림이 다른 토스트에 밀려도 확인할 수 있게 제목을 기록해 둔다
      if (!w.__toastLog) {
        w.__toastLog = []
        const orig = w.__catStudio.pushToast.bind(w.__catStudio)
        w.__catStudio.pushToast = (title, sub) => { w.__toastLog.push(title); return orig(title, sub) }
      }
      clearInterval(timer)
    }
  }, 30)
})
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()))

const st = () => page.evaluate(() => {
  const g = window.__catStudio
  const s = g.state
  return {
    coins: s.coins, photos: s.photos, camLv: s.camLv, lightLv: s.lightLv, zoneLv: s.zoneLv, decorLv: s.decorLv,
    staff: s.staff, dex: Object.keys(s.dex), shop: s.shop, shopOwned: s.shopOwned, muted: s.muted, fever: g.isFever,
    cats: g.cats.length, spawns: s.spawned, branchLv: s.branchLv, feverReady: s.feverReady,
    warm: g.warm, earlyBonus: g.earlyBonus, offline: g.offlineReport,
    missions: s.missions ? s.missions.missions.map((m) => ({ kind: m.kind, goal: m.goal, progress: m.progress, reward: m.reward, claimed: m.claimed })) : [],
    missionRound: s.missions ? s.missions.round : 0,
    missionClaimed: s.missions ? s.missions.claimedCount : 0,
    combo: g.combo, comboFx: g.comboFx,
    accessories: g.cats.map((c) => c.accessory).filter(Boolean).length,
  }
})
const closeSheet = async () => {
  if (await page.locator('.sheet').count()) {
    await page.locator('.sheet-head button').click()
    await page.waitForTimeout(280)
  }
}
const tap = async (n = 10, gap = 60) => {
  for (let i = 0; i < n; i++) {
    await page.mouse.click(196, 430)
    await page.waitForTimeout(gap)
  }
  await page.waitForTimeout(250)
}
const earn = async (target, maxLoops = 14) => {
  let loops = 0
  while ((await st()).coins < target && loops < maxLoops) {
    await closeSheet()
    await tap(14)
    loops++
  }
}

await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)

const s0 = await st()
ok('loads with the studio scene', await page.locator('canvas.scene').isVisible())
ok('cats are already inside', s0.cats >= 1, 'cats=' + s0.cats)
ok('a fresh save starts at 0 coins', live ? true : s0.coins === 0, 'coins=' + s0.coins)
ok('the onboarding badge points at the photo stool', await page.locator('[data-testid="onboarding-badge"]').isVisible())
ok('the early price boost is advertised in the HUD', /초반/.test(await page.getByTestId('rate-line').innerText()), await page.getByTestId('rate-line').innerText())

// ---- tap the photo zone ---------------------------------------------------
await tap(12)
await page.waitForTimeout(2200)
await tap(12)
const s1 = await st()
ok('tapping earns coins', s1.coins > 0, `${s0.coins} -> ${s1.coins}`)
ok('tapping takes photos of seated cats', s1.photos >= 1, 'photos=' + s1.photos)
ok('the dex records the first customer', s1.dex.length >= 1, s1.dex.join(','))
ok('first photos get the early price boost', s1.earlyBonus === 1.4, 'earlyBonus=' + s1.earlyBonus + ' photos=' + s1.photos)

// ---- 탭 좌표 정확도 (scene.ts 렌더러 390×900 변환과 1:1) -----------------
// 화면 좌표를 렌더러 공식으로 계산해 누르면, 게임에는 같은 논리 좌표가 들어와야 한다.
const coord = await page.evaluate(() => {
  const g = window.__catStudio
  const cv = document.querySelector('canvas.scene')
  const r = cv.getBoundingClientRect()
  const scale = Math.max(r.width / 390, r.height / 900)
  const ox = (r.width - 390 * scale) / 2
  const toScreen = (x, y) => ({ x: r.left + ox + x * scale, y: r.top + y * scale })
  const push = (p) => cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: p.x, clientY: p.y, bubbles: true, pointerType: 'touch' }))
  const seen = []
  const orig = g.tapScene.bind(g)
  g.tapScene = (x, y) => { seen.push([x, y]); orig(x, y) }
  const targets = [[303, 326], [60, 500], [196, 430], [200, 700]]
  for (const [lx, ly] of targets) push(toScreen(lx, ly))
  g.tapScene = orig
  // 스파클이 탭한 자리에 찍히는지 — 같은 프레임 안에서 읽어 흘러간 거리 없음
  g.particles = []
  const seatScreen = toScreen(303, 326)
  push(seatScreen)
  const sparkle = g.particles.filter((p) => p.kind === 'sparkle').map((p) => [p.x, p.y])
  return { scale, ox, rect: { left: r.left, top: r.top, w: r.width, h: r.height }, seen, targets, sparkle, seatScreen }
})
const errX = Math.max(...coord.seen.map((p, i) => Math.abs(p[0] - coord.targets[i][0])))
const errY = Math.max(...coord.seen.map((p, i) => Math.abs(p[1] - coord.targets[i][1])))
ok('screen taps map onto the renderer\'s logical coordinates', coord.seen.length === 4 && errX <= 1 && errY <= 1, `maxErr=${errX.toFixed(2)},${errY.toFixed(2)} scale=${coord.scale.toFixed(3)} ox=${coord.ox.toFixed(1)}`)
ok('the sparkle burst lands on the tapped point', coord.sparkle.length >= 3 && Math.abs(coord.sparkle[0][0] - 303) < 0.01 && Math.abs(coord.sparkle[0][1] - 322) < 0.01, JSON.stringify(coord.sparkle[0]))

// 스툴 중앙을 화면에서 눌러 손님 사진이 찍히는지(히트 판정)
const hit = await page.evaluate(async () => {
  const g = window.__catStudio
  const cv = document.querySelector('canvas.scene')
  const r = cv.getBoundingClientRect()
  const scale = Math.max(r.width / 390, r.height / 900)
  const ox = (r.width - 390 * scale) / 2
  // 스툴에 손님 한 명을 확실히 앉혀 둔다
  const cat = g.cats.find((c) => c.phase === 'queue') || g.cats.find((c) => c.phase === 'enter') || g.cats[0]
  if (cat) { cat.phase = 'sit'; cat.path = []; cat.x = 303; cat.y = 326; cat.patience = 0 }
  const before = g.state.photos
  cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + ox + 303 * scale, clientY: r.top + 326 * scale, bubbles: true, pointerType: 'touch' }))
  return { before, after: g.state.photos, seated: !!cat }
})
ok('tapping the stool centre takes the seated customer\'s photo', hit.seated && hit.after > hit.before, JSON.stringify(hit))

// 빈 스툴을 화면에서 누르면 셔터 예열 게이지가 차오르고, 예열 표시가 그 자리에 있다
const emptyTap = await page.evaluate(() => {
  const g = window.__catStudio
  const cv = document.querySelector('canvas.scene')
  const r = cv.getBoundingClientRect()
  const scale = Math.max(r.width / 390, r.height / 900)
  const ox = (r.width - 390 * scale) / 2
  g.cats = g.cats.filter((c) => c.phase !== 'sit')
  g.warm = 0.1
  g.floats = []
  const before = g.warm
  cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + ox + 303 * scale, clientY: r.top + 326 * scale, bubbles: true, pointerType: 'touch' }))
  const label = g.floats[g.floats.length - 1]
  return { before, after: g.warm, label: label ? { x: label.x, y: label.y, text: label.text } : null }
})
ok('tapping the empty stool from the screen charges the shutter gauge', emptyTap.after > emptyTap.before, JSON.stringify({ before: emptyTap.before, after: emptyTap.after }))
ok('the shutter gauge label sits on the stool', !!emptyTap.label && /셔터 예열/.test(emptyTap.label.text) && emptyTap.label.x === 303, JSON.stringify(emptyTap.label))

// ---- upgrade the camera ---------------------------------------------------
await earn(200)
// 세 장을 채워야 초반 안내가 꺼지는지 보기 위해 촬영을 마저 채운다
for (let i = 0; i < 40 && (await page.evaluate(() => window.__catStudio.state.photos)) < 3; i++) {
  await page.mouse.click(196, 430)
  await page.waitForTimeout(420)
}
const beforeUp = await st()
// UI 는 0.16초마다 다시 그려진다 — 세 장을 채운 직후 한 번만 기다려 안내 배지가 사라진 것을 본다
await page.waitForTimeout(260)
ok('the onboarding badge retires after three photos', beforeUp.photos >= 3 && (await page.locator('[data-testid="onboarding-badge"]').count()) === 0, 'photos=' + beforeUp.photos)
ok('the upgrade tab hints once the first upgrade is affordable', (await page.locator('[data-testid="up-hint"]').count()) > 0)
await page.getByTestId('dock-up').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-upgrade.png` })
const camBtn = page.locator('[data-testid="track-cam"] button.buy')
if ((await camBtn.count()) && !(await camBtn.isDisabled())) {
  await camBtn.click()
  await page.waitForTimeout(500)
}
const s2 = await st()
ok('camera upgrade applies', s2.camLv >= 1, 'camLv=' + s2.camLv + ' coins=' + s2.coins)
ok('the early price boost ends after the first upgrade', s2.earlyBonus === 1, 'earlyBonus=' + s2.earlyBonus)
ok('the upgrade hint badge clears once the tab is opened', (await page.locator('[data-testid="up-hint"]').count()) === 0)
await closeSheet()

// ---- hire the shooter -----------------------------------------------------
await earn(700)
await page.getByTestId('dock-staff').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-staff.png` })
const shooterBtn = page.locator('[data-testid="staff-shooter"] button.buy')
if ((await shooterBtn.count()) && !(await shooterBtn.isDisabled())) {
  await shooterBtn.click()
  await page.waitForTimeout(500)
}
await closeSheet()
const s3 = await st()
ok('the shooter cat can be hired', s3.staff.shooter === true, 'coins=' + s3.coins)
const beforeIdle = (await st())
await page.waitForTimeout(6000)
const afterIdle = (await st())
ok('idle income flows once the shooter works', afterIdle.coins > beforeIdle.coins, `${beforeIdle.coins} -> ${afterIdle.coins}`)
ok('customers cycle through the studio', afterIdle.photos > s1.photos, 'photos=' + afterIdle.photos)

// ---- dex -----------------------------------------------------------------
await page.getByTestId('dock-dex').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-dex.png` })
const dexCards = await page.locator('.dex-card').count()
const dexGot = await page.locator('.dex-card.got').count()
ok('the dex lists all 12 species', dexCards === 12, 'cards=' + dexCards)
ok('caught species are marked', dexGot >= 1, 'got=' + dexGot)
// 4단계 — 도감 하단의 본점 모델 배지
const modelBadge = page.locator('[data-testid="model-badge"]')
ok('the dex footer names the real studio', (await modelBadge.isVisible()) && /일산 대화역/.test(await modelBadge.innerText()), (await modelBadge.innerText()).replace(/\n/g, ' / '))
ok('the dex badge links to the passport guide with UTM',
  (await page.locator('[data-testid="funnel-dex"]').getAttribute('href')) === 'https://yeonhwa-photo-guide.vercel.app/?utm_source=cat_game&utm_medium=dex',
  await page.locator('[data-testid="funnel-dex"]').getAttribute('href'))
await closeSheet()

// ---- shop ----------------------------------------------------------------
await page.getByTestId('dock-shop').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-shop.png` })
await page.locator('[data-testid="shop-pass"] button').click()
await page.waitForTimeout(500)
const toastText = (await page.locator('.toast').allTextContents()).join(' | ')
const s4 = await st()
ok('shop item activates a trial', s4.shopOwned.pass === true, JSON.stringify(s4.shop))
ok('the test-version notice is shown', /테스트 버전/.test(toastText || ''), toastText || '')
ok('shop clicks are counted locally', (s4.shop.pass || 0) >= 1, JSON.stringify(s4.shop))
// 4단계 — 상점 클릭 집계 옆에 여권 가이드 유입 클릭 집계가 나란히 보인다
const funnelTally = await page.locator('[data-testid="funnel-clicks"]').innerText()
ok('the passport-guide click tally sits beside the shop tally', /여권 가이드로 나간 클릭 \d+회/.test(funnelTally) && (await page.locator('.testbox').innerText()).includes('총 체험 클릭'), funnelTally)
await closeSheet()

// ---- audio ---------------------------------------------------------------
const muteBefore = (await st()).muted
await page.getByTestId('mute').click()
await page.waitForTimeout(300)
const muteAfter = (await st()).muted
ok('audio mute toggles', muteAfter !== muteBefore, `${muteBefore} -> ${muteAfter}`)
await page.getByTestId('mute').click()
await page.waitForTimeout(200)

// ---- fever ---------------------------------------------------------------
if (!(await st()).fever) {
  await page.getByTestId('fever').click()
  await page.waitForTimeout(400)
}
const s5 = await st()
ok('fever time starts', s5.fever === true)
ok('the fever button locks during the boost', await page.getByTestId('fever').isDisabled())
const feverOn = (await page.getByTestId('fever').innerText()).replace(/\s+/g, ' ')
ok('the fever button marks the running boost', /🔥/.test(feverOn), feverOn)
await page.screenshot({ path: `${prefix}-fever.png` })

// 쿨다운 표기: 숫자만이 아니라 '대기 N초'로 구분되는지
await page.evaluate(() => { window.__catStudio.state.feverEnd = 0 })
await page.waitForTimeout(400)
const feverCool = (await page.getByTestId('fever').innerText()).replace(/\s+/g, ' ')
ok('the fever cooldown reads 대기 N초', /대기\s*\d+초/.test(feverCool), feverCool)

// ---- 오늘의 미션 ---------------------------------------------------------
const ms0 = await st()
ok('a fresh day seeds three missions', ms0.missions.length === 3, JSON.stringify(ms0.missions.map((m) => m.kind)))
ok('the photo mission is always one of them', ms0.missions.some((m) => m.kind === 'shots'), ms0.missions.map((m) => m.kind).join(','))
ok('the missions are all different', new Set(ms0.missions.map((m) => m.kind)).size === 3)
const pillText = (await page.getByTestId('mission-pill').innerText()).replace(/\s+/g, ' ')
ok('the mission pill sits above the dock', await page.getByTestId('mission-pill').isVisible() && /미션\s*\d\/3/.test(pillText), pillText)
const pillBox = await page.getByTestId('mission-pill').boundingBox()
const dockBox = await page.locator('.dock').boundingBox()
ok('the mission pill does not cover the dock', !!pillBox && !!dockBox && pillBox.y + pillBox.height <= dockBox.y + 1, JSON.stringify({ pillBottom: pillBox && Math.round(pillBox.y + pillBox.height), dockTop: dockBox && Math.round(dockBox.y) }))

await page.getByTestId('mission-pill').click()
await page.waitForTimeout(360)
ok('the mission sheet lists the three missions', (await page.locator('[data-testid="mission-card"]').count()) === 3)
for (const m of ms0.missions) {
  ok(`the mission sheet has the ${m.kind} card`, (await page.locator(`[data-testid="mission-card"][data-kind="${m.kind}"]`).count()) === 1)
}
const cardText = (await page.locator('[data-testid="mission-card"]').first().innerText()).replace(/\s+/g, ' ')
ok('mission cards show progress and the coin reward', /\d+\s*\/\s*\d+/.test(cardText) && /\+[\d,]+\s*코인/.test(cardText), cardText)
await page.screenshot({ path: `${prefix}-missions.png` })
await closeSheet()

// 사진 미션을 실제 촬영으로 달성한다 (목표가 이미 찼으면 그대로 수령)
const shotsGoal = await page.evaluate(() => {
  const g = window.__catStudio
  const m = g.state.missions.missions.find((x) => x.kind === 'shots')
  return { goal: m.goal, progress: m.progress, reward: m.reward }
})
for (let i = 0; i < 24; i++) {
  const now = await page.evaluate(() => {
    const g = window.__catStudio
    const m = g.state.missions.missions.find((x) => x.kind === 'shots')
    return m ? m.progress : 0
  })
  if (now >= shotsGoal.goal) break
  await page.evaluate(() => {
    const g = window.__catStudio
    let cat = g.cats.find((c) => c.phase === 'sit')
    if (!cat) {
      cat = g.cats.find((c) => c.phase === 'queue') || g.cats[0]
      if (cat) { cat.phase = 'sit'; cat.path = []; cat.x = 303; cat.y = 326; cat.patience = 0 }
    }
  })
  await page.mouse.click(196, 430)
  await page.waitForTimeout(300)
}
const shotsDone = await page.evaluate(() => {
  const g = window.__catStudio
  const m = g.state.missions.missions.find((x) => x.kind === 'shots')
  return { goal: m.goal, progress: m.progress, reward: m.reward, claimed: m.claimed }
})
ok('taking photos fills the photo mission', shotsDone.progress >= shotsDone.goal, JSON.stringify(shotsDone))
ok('the pill turns green when a reward is waiting', (await page.getByTestId('mission-pill').getAttribute('data-claimable')) !== '0', await page.getByTestId('mission-pill').getAttribute('data-claimable'))

await page.getByTestId('mission-pill').click()
await page.waitForTimeout(320)
const claimBtn = page.locator('[data-testid="mission-card"][data-kind="shots"] [data-testid="mission-claim"]')
ok('the completed mission offers 보상 받기', (await claimBtn.count()) === 1 && !(await claimBtn.isDisabled()))
const coinsBeforeClaim = (await st()).coins
await claimBtn.click()
await page.waitForTimeout(450)
const afterClaim = await st()
const shotsAfter = afterClaim.missions.find((m) => m.kind === 'shots')
ok('claiming pays the mission coin reward', afterClaim.coins >= coinsBeforeClaim + shotsDone.reward, `${coinsBeforeClaim} + ${shotsDone.reward} -> ${afterClaim.coins}`)
ok('the mission is stamped as collected', !!shotsAfter && shotsAfter.claimed === true && afterClaim.missionClaimed === 1, JSON.stringify(shotsAfter))
ok('the claim button is replaced by the 수령 완료 stamp', (await page.locator('[data-testid="mission-card"][data-kind="shots"] [data-testid="mission-claimed"]').count()) === 1)

// 나머지 두 미션은 진행도를 채운 뒤 실제 버튼으로 수령한다
await page.evaluate(() => {
  const g = window.__catStudio
  for (const m of g.state.missions.missions) if (!m.claimed) m.progress = m.goal
})
await page.waitForTimeout(320)
let claimedNow = 0
for (let i = 0; i < 4; i++) {
  // 세트가 넘어갔으면 멈춘다 — 새 세트가 곧바로 달성될 수 있어 더 누르면 새 세트를 수령하게 된다
  const now = await page.evaluate(() => ({ round: window.__catStudio.state.missions.round, claimed: window.__catStudio.state.missions.claimedCount }))
  if (now.round > ms0.missionRound && now.claimed === 0) break
  const btn = page.locator('[data-testid="mission-claim"]:not([disabled])').first()
  if ((await btn.count()) === 0) break
  await btn.click()
  await page.waitForTimeout(420)
  claimedNow++
}
const rolled = await st()
ok('collecting every mission rolls the next set', rolled.missionRound === ms0.missionRound + 1 && rolled.missionClaimed === 0 && rolled.missions.length === 3 && rolled.missions.every((m) => !m.claimed && m.goal > 0 && m.progress < m.goal), JSON.stringify({ round: rolled.missionRound, claimed: rolled.missionClaimed, missions: rolled.missions }))
const toastLog = await page.evaluate(() => window.__toastLog || [])
ok('the new set is announced to the player', toastLog.some((t) => /새 미션 세트/.test(t)), (await page.locator('.toast').allTextContents()).join(' | ') + ' · 기록: ' + toastLog.slice(-3).join(' / '))
ok('the new set is a fresh three missions', rolled.missions.length === 3 && new Set(rolled.missions.map((m) => m.kind)).size === 3)
await page.screenshot({ path: `${prefix}-missions-new.png` })
await closeSheet()

// ---- 연속 탭 콤보 ---------------------------------------------------------
await page.evaluate(() => { window.__catStudio.combo = 0 })
for (let i = 0; i < 5; i++) {
  await page.mouse.click(196, 430)
  await page.waitForTimeout(170)
}
await page.waitForTimeout(120)
const badge = page.getByTestId('combo-badge')
ok('five quick shots raise the combo badge', await badge.isVisible())
const badgeText = (await badge.innerText()).replace(/\s+/g, ' ')
ok('the badge counts the combo', /5\s*COMBO/.test(badgeText), badgeText)
ok('the 5-combo bonus badge is shown', await page.getByTestId('combo-bonus').isVisible(), await page.getByTestId('combo-bonus').innerText().catch(() => ''))
const fx5 = await page.evaluate(() => window.__catStudio.comboFx)
ok('five combos pay a 20% bonus', !!fx5 && fx5.n === 5 && fx5.bonus > 0 && Math.abs(fx5.pct - 0.2) < 1e-9, JSON.stringify(fx5))
await page.screenshot({ path: `${prefix}-combo.png` })
for (let i = 0; i < 5; i++) {
  await page.mouse.click(196, 430)
  await page.waitForTimeout(170)
}
await page.waitForTimeout(120)
const fx10 = await page.evaluate(() => window.__catStudio.comboFx)
ok('ten combos pay the 50% bonus', !!fx10 && fx10.n === 10 && fx10.bonus > 0 && Math.abs(fx10.pct - 0.5) < 1e-9, JSON.stringify(fx10))
ok('the badge moves on to 10 COMBO', /10\s*COMBO/.test((await badge.innerText()).replace(/\s+/g, ' ')))
await page.waitForTimeout(1800)
ok('the combo badge fades away on its own', (await page.locator('[data-testid="combo-badge"]').count()) === 0)

// ---- empty-stool tap feedback --------------------------------------------
const warm = await page.evaluate(() => {
  const g = window.__catStudio
  g.cats = g.cats.filter((c) => c.phase !== 'sit')
  const before = g.warm
  g.tapScene(196, 420)
  return { before, after: g.warm }
})
ok('tapping with no customer charges the shutter gauge', warm.after > warm.before, JSON.stringify(warm))

// ---- persistence ---------------------------------------------------------
const beforeReload = await st()
const savedRaw = await page.evaluate(() => localStorage.getItem('cat-photo-studio-tycoon-v1'))
ok('the save is written to localStorage', !!savedRaw, 'bytes=' + (savedRaw ? savedRaw.length : 0))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(2200)
const s6 = await st()
ok('coins survive a reload', s6.coins >= beforeReload.coins, `${beforeReload.coins} -> ${s6.coins}`)
ok('upgrades and staff survive a reload', s6.camLv === beforeReload.camLv && s6.staff.shooter === true, 'camLv=' + s6.camLv)
ok('the dex survives a reload', s6.dex.length >= beforeReload.dex.length, s6.dex.join(','))
ok('the shop trial survives a reload', s6.shopOwned.pass === true)
const progressSum = (r) => r.missions.reduce((n, m) => n + m.progress, 0)
ok('mission progress survives a reload', s6.missionRound === beforeReload.missionRound && progressSum(s6) >= progressSum(beforeReload), `round ${beforeReload.missionRound}->${s6.missionRound}, progress ${progressSum(beforeReload)}->${progressSum(s6)}`)
const savedMissions = JSON.parse(savedRaw || '{}').missions
ok('the mission set is written to localStorage', !!savedMissions && Array.isArray(savedMissions.missions) && savedMissions.missions.length === 3, JSON.stringify(savedMissions && savedMissions.missions.map((m) => [m.kind, m.progress, m.goal])))
await page.screenshot({ path: `${prefix}-reload.png` })

// ---- branch sheet --------------------------------------------------------
await page.getByTestId('dock-branch').click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${prefix}-branch.png` })
ok('the branch sheet shows the current store', await page.locator('.branch-now').isVisible())
// 4단계 — 지점 패널의 본점 모델 카드
const modelCard = page.locator('[data-testid="model-card"]')
ok('the branch sheet introduces the real studio behind the game', (await modelCard.isVisible()) && /이 게임의 실제 모델: 일산 대화역 연화사진관/.test(await modelCard.innerText()), (await modelCard.innerText()).split('\n').filter(Boolean).slice(0, 3).join(' / '))
ok('the branch card links to the guide with UTM',
  (await page.locator('[data-testid="funnel-branch"]').getAttribute('href')) === 'https://yeonhwa-photo-guide.vercel.app/?utm_source=cat_game&utm_medium=branch',
  await page.locator('[data-testid="funnel-branch"]').getAttribute('href'))
ok('the branch card counts this device\'s guide clicks', /이 기기에서 \d+번 다녀갔사옵니다/.test(await page.locator('[data-testid="funnel-branch-count"]').innerText()), await page.locator('[data-testid="funnel-branch-count"]').innerText())
if (!live) {
  await page.getByRole('button', { name: '사진관 초기화' }).click()
  await page.waitForTimeout(200)
  await page.getByRole('button', { name: '취소' }).click()
  ok('reset asks before wiping', (await page.evaluate(() => window.__catStudio.state.coins)) > 0)
}
await closeSheet()

// ---- offline idle reward -------------------------------------------------
const beforeOffline = await st()
await page.evaluate(() => {
  // 게임 루프가 방금 되돌려 저장하지 않도록 업데이트를 멈춰 두고,
  // 12시간 전에 마지막 저장이 있었던 것으로 위장한다.
  window.__catStudio.update = () => {}
  window.__catStudio.saveNow = () => {}
  const k = 'cat-photo-studio-tycoon-v1'
  const d = JSON.parse(localStorage.getItem(k) || '{}')
  d.savedAt = Date.now() - 12 * 60 * 60 * 1000
  localStorage.setItem(k, JSON.stringify(d))
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1600)
const sOff = await st()
ok('coming back after a long break pays offline income', sOff.coins > beforeOffline.coins, `${beforeOffline.coins} -> ${sOff.coins}`)
ok('the welcome-back card explains the payout', await page.locator('[data-testid="offline-reward"]').isVisible())
ok('the offline payout is capped at 8 hours', !!sOff.offline && sOff.offline.seconds === 8 * 3600, JSON.stringify(sOff.offline))
await page.screenshot({ path: `${prefix}-offline.png` })
await page.locator('[data-testid="offline-reward"] .buy').click()
await page.waitForTimeout(300)
ok('the welcome-back card can be dismissed', (await page.locator('[data-testid="offline-reward"]').count()) === 0)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
ok('the offline payout is paid only once', (await page.locator('[data-testid="offline-reward"]').count()) === 0)

// final hero shot
await page.waitForTimeout(3500)
await page.screenshot({ path: `${prefix}-final.png` })

// ---- 도어벨 스로틀 ---------------------------------------------------------
// 3호점+접수냥처럼 스폰이 몰려도 도어벨이 1.2초에 한 번만 울리는지.
// 25번 강제 스폰을 두 번(사이 1.4초) 돌려 실제 호출 시각의 간격을 잰다.
const bell = await page.evaluate(async () => {
  const g = window.__catStudio
  const sfxObj = window.__catStudioAudio.sfx
  const times = []
  const orig = sfxObj.playDoorbell.bind(sfxObj)
  sfxObj.playDoorbell = () => { times.push(Date.now()) }
  const spawned0 = g.state.spawned
  // 3.4초 동안 손님을 계속 밀어 넣어(약 1000명) 도어벨이 몇 번 울리는지 잰다
  const end = Date.now() + 3400
  while (Date.now() < end) {
    for (let i = 0; i < 6; i++) {
      g.cats = []
      g.spawnTimer = 0
      g.update(0.02)
    }
    await new Promise((r) => setTimeout(r, 20))
  }
  sfxObj.playDoorbell = orig
  return { times, spawned: g.state.spawned - spawned0 }
})
const bellGaps = bell.times.slice(1).map((t, i) => t - bell.times[i])
ok(
  'the doorbell is throttled to one ring every 1.2s',
  bell.spawned >= 50 && bell.times.length >= 2 && bell.times.length <= 5 && bellGaps.every((g) => g >= 1150),
  JSON.stringify({ spawned: bell.spawned, calls: bell.times.length, gaps: bellGaps }),
)

const layout = await page.evaluate(() => {
  const dock = document.querySelector('.dock').getBoundingClientRect()
  const hud = document.querySelector('.hud').getBoundingClientRect()
  return { dockTop: Math.round(dock.top), dockBottom: Math.round(dock.bottom), hudHeight: Math.round(hud.height), w: innerWidth, h: innerHeight }
})
ok('the dock sits inside the viewport', layout.dockBottom <= layout.h + 1 && layout.hudHeight < 90, JSON.stringify(layout))
ok('no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
ok('no runtime errors', errors.length === 0, errors.join(' | '))

const passed = results.filter((r) => r.pass).length
console.log(JSON.stringify({ url, passed, total: results.length, results, errors }, null, 2))
await browser.close()
if (passed !== results.length) process.exit(2)
