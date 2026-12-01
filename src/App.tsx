import { useCallback, useEffect, useRef, useState } from 'react'
import { fmtDuration, game } from './game/engine'
import { BRANCHES, SHOP, SPECIES, STAFF, TRACKS, type Species } from './game/data'
import { render, toScenePoint } from './game/scene'
import { drawCat } from './game/drawCats'
import { bgm } from './game/bgm'
import { audioConfig, setAudioConfig, unlockAudio } from './game/audio'
import { missionStatus } from './game/missions'
import { EVENT_TUNING } from './game/events'
import { FUNNEL_LABEL, funnelTotals, guideUrl, type FunnelSource } from './game/funnel'
import MissionPill from './ui/MissionPill'
import MissionSheet from './ui/MissionSheet'
import ComboBadge from './ui/ComboBadge'
import './styles.css'

type Panel = 'dex' | 'staff' | 'up' | 'shop' | 'branch' | null

const won = (n: number) => n.toLocaleString('ko-KR')

const ICONS: Record<string, JSX.Element> = {
  dex: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 4h9a4 4 0 0 1 4 4v12H8a3 3 0 0 1-3-3z" />
      <path d="M18 20V8" />
      <circle cx="11" cy="9" r="1" />
      <path d="M8 13h6" />
    </svg>
  ),
  staff: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M15 19c0-2.4 1.6-4 4-4 1.4 0 2.4.5 3 1.4" />
    </svg>
  ),
  up: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v8" />
      <path d="M8.5 7.5 12 11l3.5-3.5" />
      <path d="M4 14v6h16v-6" />
    </svg>
  ),
  shop: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8h16l-1.2 11H5.2z" />
      <path d="M8 8V6a4 4 0 0 1 8 0v2" />
    </svg>
  ),
  branch: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10 12 4l9 6v10H3z" />
      <path d="M9.5 20v-6h5v6" />
    </svg>
  ),
}

const DOCK: { key: Exclude<Panel, null>; label: string }[] = [
  { key: 'dex', label: '도감' },
  { key: 'staff', label: '직원' },
  { key: 'up', label: '업그레이드' },
  { key: 'shop', label: '상점' },
  { key: 'branch', label: '지점' },
]

/**
 * 연화사진관 여권 가이드로 가는 조용한 링크 — 새 창으로 열리고, 누른 횟수만 이 기기에 남긴다.
 * 퀴즈·긴급 손님 결과 카드 하단과 지점·도감 패널에서만 쓴다(강제 이동·팝업 없음).
 */
function GuideLink({ source, className = '', label }: { source: FunnelSource; className?: string; label?: string }) {
  return (
    <a
      className={`funnel-link ${className}`.trim()}
      href={guideUrl(source)}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={`funnel-${source}`}
      data-utm={`utm_source=cat_game&utm_medium=${source}`}
      onClick={() => game.funnelClick(source)}
    >
      {label ?? FUNNEL_LABEL[source]}
    </a>
  )
}

function CatFace({ sp, role, size = 56, locked = false }: { sp: Species; role?: 'recep' | 'shooter' | 'retouch' | 'print' | 'golden'; size?: number; locked?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = size * dpr
    c.height = size * dpr
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, size, size)
    if (locked) {
      ctx.fillStyle = 'rgba(150, 130, 112, 0.12)'
      ctx.beginPath()
      ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(150, 130, 112, 0.55)'
      ctx.font = `800 ${size * 0.34}px system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('?', size / 2, size / 2 + 1)
      return
    }
    ctx.save()
    ctx.translate(size / 2, size - 4)
    drawCat(ctx, { sp, s: (size * 0.78) / 46, t: 0.6, facing: 1, pose: 'stand', blink: 0, role })
    ctx.restore()
  }, [sp, role, size, locked])
  return <canvas ref={ref} style={{ width: size, height: size, display: 'block' }} aria-hidden />
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [, force] = useState(0)
  const [coinsPulse, setCoinsPulse] = useState(0)
  const prevCoins = useRef(game.state.coins)
  const [toasts, setToasts] = useState<{ id: number; title: string; sub?: string }[]>([])
  const seenToasts = useRef(0)
  const [confirmReset, setConfirmReset] = useState(false)
  const [offline, setOffline] = useState(() => game.offlineReport)
  const [missionOpen, setMissionOpen] = useState(false)

  // main loop
  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!canvas || !stage) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let raf = 0
    let last = performance.now()
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = stage.clientWidth
      const h = stage.clientHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = w + 'px'
      canvas.style.height = h + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(stage)
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now
      game.update(dt)
      render(ctx, game, canvas.width, canvas.height)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])

  // BGM + 오디오 잠금 해제 — 첫 터치/클릭에서 resume() (모바일 Safari/Chrome)
  useEffect(() => {
    unlockAudio()
    bgm.start()
    return () => bgm.dispose()
  }, [])

  // flush the save when the tab is hidden or reloaded
  useEffect(() => {
    const flush = () => game.saveNow()
    const onVis = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  // UI refresh
  useEffect(() => {
    const id = window.setInterval(() => {
      force((n) => (n + 1) % 100000)
      if (game.state.coins !== prevCoins.current) {
        prevCoins.current = game.state.coins
        setCoinsPulse((n) => n + 1)
      }
      const fresh = game.toasts.filter((t) => t.id > seenToasts.current)
      if (fresh.length) {
        seenToasts.current = fresh[fresh.length - 1].id
        setToasts((cur) => [...cur, ...fresh].slice(-3))
      }
    }, 160)
    return () => window.clearInterval(id)
  }, [])

  // toast expiry
  useEffect(() => {
    if (!toasts.length) return
    const id = window.setTimeout(() => setToasts((cur) => cur.slice(1)), 3600)
    return () => window.clearTimeout(id)
  }, [toasts])

  // offline reward card dismisses itself so it never blocks play
  useEffect(() => {
    if (!offline) return
    const id = window.setTimeout(() => {
      game.offlineReport = null
      setOffline(null)
    }, 9000)
    return () => window.clearTimeout(id)
  }, [offline])

  const closeOffline = () => {
    game.offlineReport = null
    setOffline(null)
  }

  const onTap = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    // 렌더러(scene.ts render)와 같은 변환을 쓴다 — 탭한 자리에 그대로 스파클·예열이 찍힌다
    const p = toScenePoint(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height)
    game.tapScene(p.x, p.y)
  }, [])

  const s = game.state
  const dexCount = Object.keys(s.dex).length
  const missions = s.missions
  const mStatus = missionStatus(missions)
  const fever = game.isFever
  const feverCd = game.feverCooldown()
  const nextBranch = game.nextBranch()
  const perShot = Math.round(3 * game.mult)
  const topProduct = Object.entries(s.shop).sort((a, b) => b[1] - a[1])[0]
  const shopClicks = Object.values(s.shop).reduce((a, b) => a + b, 0)
  const funnel = funnelTotals(s.funnel)
  // 초반 안내: 첫 세 장 전에는 촬영대 위 안내 배지, 그 뒤 업그레이드가 가능해지면 탭 배지
  const showCoach = s.photos < 3
  const nextCosts = TRACKS
    .map((tr) => tr.levels[s[`${tr.key}Lv` as 'camLv' | 'lightLv' | 'zoneLv' | 'decorLv'] + 1]?.cost)
    .filter((v): v is number => typeof v === 'number')
  const cheapestUpgrade = nextCosts.length ? Math.min(...nextCosts) : null
  const upHint = !showCoach && !s.tutorial.upHintSeen && cheapestUpgrade !== null && s.coins >= cheapestUpgrade
  void nextBranch

  return (
    <div className="app">
      <div className="stage" ref={stageRef}>
        <canvas ref={canvasRef} className="scene" onPointerDown={onTap} />

        <header className="hud">
          <div className="coins">
            <span className="coin-ico" aria-hidden>₩</span>
            <div className="coin-text">
              <strong className={coinsPulse % 2 ? 'bump' : ''} data-testid="coins">{game.fmt(s.coins)}</strong>
              <small data-testid="rate-line">
                {BRANCHES[s.branchLv].short} · 사진 단가 ×{game.mult.toFixed(1)}
                {game.earlyBonus > 1 && <span className="early-chip"> · 초반 +{Math.round((game.earlyBonus - 1) * 100)}%</span>}
              </small>
            </div>
          </div>
          <div className="hud-right">
            <button
              className={`fever ${fever ? 'on' : ''} ${!fever && feverCd > 0 ? 'cooling' : ''}`}
              data-testid="fever"
              onClick={() => game.startFever()}
              disabled={fever || feverCd > 0}
              aria-label={fever ? `피버 타임 진행 중 ${game.feverLeft()}초` : feverCd > 0 ? `피버 대기 ${feverCd}초` : '피버 타임'}
            >
              <span className="fever-emoji" aria-hidden>{fever ? '🔥' : '✦'}</span>
              <span>{fever ? `${game.feverLeft()}초` : feverCd > 0 ? `대기 ${feverCd}초` : '피버'}</span>
            </button>
            <button
              className="icon-btn"
              data-testid="mute"
              aria-label={s.muted ? '소리 켜기' : '소리 끄기'}
              onClick={() => game.toggleMute()}
            >
              {s.muted ? (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                  <path d="M4 9h3l4-3v12l-4-3H4z" />
                  <path d="m15 9 5 6M20 9l-5 6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                  <path d="M4 9h3l4-3v12l-4-3H4z" />
                  <path d="M15 8.5a5 5 0 0 1 0 7M17.5 6a8 8 0 0 1 0 12" />
                </svg>
              )}
            </button>
          </div>
        </header>

        {fever && <div className="fever-ribbon">바이럴 대박 · 수익 2배</div>}

        <ComboBadge fx={game.comboFx} />

        <div className="toasts">
          {toasts.map((t) => (
            <div className="toast" key={t.id}>
              <strong>{t.title}</strong>
              {t.sub && <span>{t.sub}</span>}
            </div>
          ))}
        </div>

        {showCoach && (
          <div className="coach" data-testid="onboarding-badge" role="status">
            <b>👆 고양이 손님을 톡톡 눌러 사진을 찍어보세요!</b>
            <span>
              {s.photos === 0 ? '첫 사진을 남겨 보세요' : `${s.photos}장 완료 · ${3 - s.photos}장 남았습니다`}
              {' · '}3장을 찍으면 첫 업그레이드가 열립니다
            </span>
          </div>
        )}

        <MissionPill
          done={mStatus.done}
          total={missions.missions.length}
          claimable={mStatus.claimable}
          onOpen={() => setMissionOpen(true)}
        />

        <nav className="dock">
          {DOCK.map((d) => (
            <button
              key={d.key}
              className={`dock-btn ${panel === d.key ? 'active' : ''}`}
              data-testid={`dock-${d.key}`}
              onClick={() => {
                setPanel(panel === d.key ? null : d.key)
                if (d.key === 'up') game.seenUpgradeHint()
              }}
            >
              <span className="dock-ico">{ICONS[d.key]}</span>
              <span>{d.label}</span>
              {d.key === 'dex' && <i className="dot">{dexCount}/{SPECIES.length}</i>}
              {d.key === 'staff' && !s.staff.shooter && <i className="dot hint">!</i>}
              {d.key === 'up' && upHint && <i className="dot hint soft" data-testid="up-hint">!</i>}
              {d.key === 'up' && !upHint && <i className="dot">{s.camLv + s.lightLv + s.zoneLv + s.decorLv}</i>}
            </button>
          ))}
        </nav>
      </div>

      {offline && (        <div className="offline-wrap" data-testid="offline-reward" onClick={closeOffline}>
          <div className="offline-card" onClick={(e) => e.stopPropagation()}>
            <em aria-hidden>🐾</em>
            <strong>다녀오신 사이에도 찰칵!</strong>
            <p>
              촬영냥이 <b>{offline.photos}장</b>을 찍어 <b>₩{won(offline.coins)}</b>을 벌어 두었사옵니다.
              <br />
              {fmtDuration(offline.seconds)} 동안의 수익
              {offline.away > offline.seconds + 1 ? ' · 8시간까지만 인정되옵니다' : ''}
            </p>
            <button className="buy" onClick={closeOffline}>고맙다냥 · 확인</button>
          </div>
        </div>
      )}

      {panel && (
        <div className="sheet-wrap" onClick={() => setPanel(null)}>
          <section className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grab" />
            <header className="sheet-head">
              <h2>
                {panel === 'dex' && '고양이 손님 도감'}
                {panel === 'staff' && '사진관 직원'}
                {panel === 'up' && '스튜디오 업그레이드'}
                {panel === 'shop' && '상점 (테스트 버전)'}
                {panel === 'branch' && '지점 확장 · 설정'}
              </h2>
              <button className="icon-btn sm" onClick={() => setPanel(null)} aria-label="닫기">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            </header>

            <div className="sheet-body">
              {panel === 'dex' && (
                <>
                  <p className="lead">사진을 찍어 준 손님은 자동으로 기록됩니다. 새 손님을 만나면 코인 보상이 옵니다.</p>
                  <div className="progress">
                    <div className="bar"><i style={{ width: `${(dexCount / SPECIES.length) * 100}%` }} /></div>
                    <span>{dexCount} / {SPECIES.length} 종</span>
                  </div>
                  <div className="dex-grid">
                    {SPECIES.map((sp) => {
                      const e = s.dex[sp.id]
                      return (
                        <div className={`dex-card ${e ? 'got' : ''}`} key={sp.id} data-testid={`dex-${sp.id}`}>
                          <div className="dex-face">
                            <CatFace sp={sp} locked={!e} size={54} />
                            {sp.rarity !== 'common' && <i className={`rar ${sp.rarity}`}>{sp.rarity === 'vip' ? 'VIP' : 'RARE'}</i>}
                          </div>
                          <strong>{e ? sp.name : '???'}</strong>
                          <small>{e ? `${e.count}번 촬영` : '아직 못 만남'}</small>
                          {e && <p>{sp.dexNote}</p>}
                        </div>
                      )
                    })}
                  </div>
                  <div className="model-badge" data-testid="model-badge">
                    <span>🐾 이 게임의 실제 모델 · 일산 대화역 <b>연화사진관</b></span>
                    <GuideLink source="dex" />
                  </div>
                </>
              )}

              {panel === 'staff' && (
                <>
                  <p className="lead">고양이 직원을 고용하면 손님이 더 자주 오고, 자동으로 찍고 벌어들입니다.</p>
                  <div className="staff-list">
                    {STAFF.map((st) => {
                      const hired = s.staff[st.key]
                      const can = s.coins >= st.cost
                      return (
                        <div className={`staff-card ${hired ? 'hired' : ''}`} key={st.key} data-testid={`staff-${st.key}`}>
                          <div className="staff-face">
                            <CatFace sp={SPECIES[st.key === 'recep' ? 1 : st.key === 'shooter' ? 0 : st.key === 'retouch' ? 2 : 4]} role={st.key} size={58} />
                          </div>
                          <div className="staff-info">
                            <strong>{st.name} <i>{st.role}</i></strong>
                            <p>{st.desc}</p>
                          </div>
                          <button
                            className="buy"
                            disabled={hired || !can}
                            onClick={() => game.buyStaff(st.key)}
                          >
                            {hired ? '출근 중' : <>₩ {won(st.cost)}</>}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                  <p className="note">촬영냥 없이도 직접 톡톡 찍을 수 있습니다. 촬영냥은 자리를 비워도 알아서 찰칵!</p>
                </>
              )}

              {panel === 'up' && (
                <>
                  <p className="lead">업그레이드하면 사진관이 눈에 띄게 바뀌고 사진 한 장의 단가가 올라갑니다.</p>
                  {TRACKS.map((tr) => {
                    const lv = s[`${tr.key}Lv` as 'camLv' | 'lightLv' | 'zoneLv' | 'decorLv']
                    const next = tr.levels[lv + 1]
                    const can = next ? s.coins >= next.cost : false
                    return (
                      <div className="track" key={tr.key} data-testid={`track-${tr.key}`}>
                        <div className="track-head">
                          <span className="track-name">{tr.name}</span>
                          <span className="pips">
                            {tr.levels.map((_, i) => <i key={i} className={i <= lv ? 'on' : ''} />)}
                          </span>
                        </div>
                        <div className="track-now">{tr.levels[lv].name}<small>{tr.levels[lv].desc}</small></div>
                        {next ? (
                          <button className="buy wide" disabled={!can} onClick={() => game.upgrade(tr.key)}>
                            <span>{next.name} <small>{next.desc}</small></span>
                            <b>₩ {won(next.cost)}</b>
                          </button>
                        ) : (
                          <div className="maxed">최고 단계입니다 · 만렙 축하드립니다!</div>
                        )}
                      </div>
                    )
                  })}
                </>
              )}

              {panel === 'shop' && (
                <>
                  <p className="lead">상점은 체험용입니다. 실제 결제는 일어나지 않고, 누른 만큼 이 기기에만 기록됩니다.</p>
                  <div className="shop-grid">
                    {SHOP.map((it) => {
                      const owned = !!s.shopOwned[it.id]
                      const clicks = s.shop[it.id] || 0
                      return (
                        <div className={`shop-card ${owned ? 'owned' : ''}`} key={it.id} data-testid={`shop-${it.id}`}>
                          <div className="shop-top">
                            <i className={`badge ${it.icon}`}>{it.badge}</i>
                            <b>{it.price}</b>
                          </div>
                          <strong>{it.name}</strong>
                          <p>{it.desc}</p>
                          <button className="buy wide" onClick={() => game.shopClick(it.id)}>
                            {owned ? '체험 중 · 다시 체험' : '무료 체험하기'}
                          </button>
                          <small className="clickstat">체험 클릭 {clicks}회</small>
                        </div>
                      )
                    })}
                  </div>
                  <div className="testbox">
                    <strong>테스트 집계</strong>
                    <span>총 체험 클릭 {shopClicks}회 · 인기 1위 {topProduct ? SHOP.find((x) => x.id === topProduct[0])?.name : '아직 없음'}</span>
                    <span data-testid="funnel-clicks">
                      여권 가이드로 나간 클릭 {funnel.total}회 (퀴즈 {funnel.quiz} · 긴급 {funnel.urgent} · 지점 {funnel.branch} · 도감 {funnel.dex})
                    </span>
                    <em>실제 결제 0원 · 데이터는 이 브라우저에만 저장됩니다.</em>
                  </div>
                </>
              )}

              {panel === 'branch' && (
                <>
                  <div className="branch-now">
                    <div>
                      <small>현재 지점</small>
                      <strong>{BRANCHES[s.branchLv].name}</strong>
                      <p>영구 수익 배율 ×{BRANCHES[s.branchLv].mult} · 사진 한 장 +{game.fmt(perShot)}</p>
                    </div>
                    <div className="branch-sign">
                      <span>{BRANCHES[s.branchLv].short}</span>
                    </div>
                  </div>
                  <div className="branch-list">
                    {BRANCHES.slice(1).map((b, i) => {
                      const lv = i + 1
                      const opened = s.branchLv >= lv
                      const can = s.branchLv === lv - 1 && s.coins >= b.cost
                      return (
                        <div className={`branch-row ${opened ? 'open' : ''}`} key={b.name}>
                          <div>
                            <strong>{b.name}</strong>
                            <small>{b.desc}</small>
                          </div>
                          {opened ? <i className="stamp">오픈</i> : (
                            <button className="buy" disabled={!can} onClick={() => game.openBranch()}>₩ {game.fmt(b.cost)}</button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <div className="model-card" data-testid="model-card">
                    <span className="model-tag">본점 모델</span>
                    <strong>🐾 이 게임의 실제 모델: 일산 대화역 연화사진관</strong>
                    <p>여권·증명사진은 1:1 보정으로 마무리합니다. 규격은 그대로 두고 조명과 잡티만 손보는 방식이라냥.</p>
                    <GuideLink source="branch" />
                    <em className="model-count" data-testid="funnel-branch-count">이 기기에서 {funnel.branch}번 다녀갔사옵니다</em>
                  </div>
                  <div className="stats">
                    <div><small>누적 촬영</small><strong>{game.fmt(s.photos)}장</strong></div>
                    <div><small>누적 수익</small><strong>₩ {game.fmt(s.totalEarned)}</strong></div>
                    <div><small>만난 손님</small><strong>{dexCount}종</strong></div>
                    <div><small>찾아온 손님</small><strong>{game.fmt(s.spawned)}명</strong></div>
                    <div><small>여권 퀴즈</small><strong data-testid="quiz-record">{game.events.correct} / {game.events.correct + game.events.wrong} 정답</strong></div>
                    <div><small>긴급 응대</small><strong data-testid="urgent-record">{game.events.urgentDone}건</strong></div>
                  </div>
                  <div className="audio-box" data-testid="audio-settings">
                    <div className="audio-row">
                      <span>마스터 볼륨</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={audioConfig.master}
                        aria-label="마스터 볼륨"
                        onChange={(e) => {
                          setAudioConfig({ master: Number(e.target.value) })
                          force((n) => n + 1)
                        }}
                      />
                      <b>{audioConfig.master}</b>
                    </div>
                    <div className="audio-row">
                      <span>소리 항목</span>
                      <button
                        className={`ghost chip ${audioConfig.bgm ? 'on' : ''}`}
                        data-testid="toggle-bgm"
                        onClick={() => {
                          setAudioConfig({ bgm: !audioConfig.bgm })
                          force((n) => n + 1)
                        }}
                      >
                        BGM {audioConfig.bgm ? '켜짐' : '꺼짐'}
                      </button>
                      <button
                        className={`ghost chip ${audioConfig.sfx ? 'on' : ''}`}
                        data-testid="toggle-sfx"
                        onClick={() => {
                          setAudioConfig({ sfx: !audioConfig.sfx })
                          force((n) => n + 1)
                        }}
                      >
                        효과음 {audioConfig.sfx ? '켜짐' : '꺼짐'}
                      </button>
                    </div>
                  </div>
                  <div className="settings">
                    <button className="ghost" onClick={() => game.toggleMute()}>{s.muted ? '소리 켜기' : '소리 끄기'}</button>
                    {!confirmReset ? (
                      <button className="ghost danger" onClick={() => setConfirmReset(true)}>사진관 초기화</button>
                    ) : (
                      <div className="confirm">
                        <span>정말 처음부터 시작할까요?</span>
                        <button className="ghost danger" onClick={() => { game.reset(); setConfirmReset(false) }}>초기화</button>
                        <button className="ghost" onClick={() => setConfirmReset(false)}>취소</button>
                      </div>
                    )}
                  </div>
                  <p className="note">자동 저장 중 · 앱을 닫아도 이어서 플레이됩니다. (브라우저 저장소 사용)</p>
                </>
              )}
            </div>
          </section>
        </div>
      )}

      <MissionSheet
        open={missionOpen}
        round={missions.round}
        missions={missions.missions}
        claimedCount={missions.claimedCount}
        onClose={() => setMissionOpen(false)}
        onClaim={(id) => game.claimMissionReward(id)}
      />

      {game.events.quiz && (() => {
        const cur = game.events.quiz!
        const q = cur.q
        return (
          <div className="evt-wrap" data-testid="event-quiz" role="dialog" aria-label="여권사진 미니 퀴즈">
            <div className="evt-card">
              <div className="evt-head">
                <span className="evt-tag">여권사진 미니 퀴즈</span>
                <button className="evt-x" onClick={() => game.events.dismiss()} aria-label="닫기">✕</button>
              </div>
              <p className="evt-ask" data-testid="quiz-ask">{q.ask}</p>
              <div className={`evt-opts ${q.kind === 'ox' ? 'ox' : ''}`}>
                {q.options.map((label, i) => {
                  const picked = cur.result?.picked === i
                  const right = !!cur.result && i === q.answer
                  return (
                    <button
                      key={i}
                      className={`evt-opt ${right ? 'right' : picked ? 'wrong' : ''}`}
                      data-testid={`quiz-opt-${i}`}
                      disabled={!!cur.result}
                      onClick={() => game.events.answer(i)}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
              {cur.result ? (
                <div className={`evt-result ${cur.result.correct ? 'good' : 'soft'}`} data-testid="quiz-result">
                  <div className="evt-line">
                    <strong>{cur.result.correct ? '정답이라냥!' : '아깝다냥!'}</strong>
                    <b>+{game.fmt(cur.result.coins)} 코인</b>
                  </div>
                  <p className="evt-tip"><i>여권 규정</i>{q.tip}</p>
                  {cur.result.correct
                    ? <p className="evt-note">피버 쿨다운 {EVENT_TUNING.quizFeverCutMs / 1000}초 단축됐다냥!</p>
                    : <p className="evt-note">{q.note}</p>}
                  <button className="buy wide" data-testid="quiz-next" onClick={() => game.events.dismiss()}>
                    확인 · 다음 손님 맞기
                  </button>
                  <GuideLink source="quiz" />
                </div>
              ) : (
                <>
                  <div className="evt-clock" aria-hidden>
                    <i style={{ width: `${(cur.msLeft / (EVENT_TUNING.quizTimeoutSec * 1000)) * 100}%` }} />
                  </div>
                  <small className="evt-hint">정답이면 보너스 코인 · 틀려도 여권 규정 팁을 드린다냥</small>
                </>
              )}
            </div>
          </div>
        )
      })()}

      {game.events.urgent && (() => {
        const cur = game.events.urgent!
        const o = cur.order
        const left = Math.max(0, o.taps - cur.taps)
        return (
          <div className="evt-wrap urgent" data-testid="event-urgent" role="dialog" aria-label="긴급 손님">
            <div className="evt-card urgent">
              <div className="evt-head">
                <span className="evt-tag">긴급 손님 · {o.title}</span>
                {!cur.result && (
                  <span className="evt-timer" data-testid="urgent-timer">
                    {(Math.max(0, cur.msLeft) / 1000).toFixed(1)}초
                  </span>
                )}
              </div>
              <p className="evt-call" data-testid="urgent-call">{o.call}</p>
              {cur.result ? (
                <div className={`evt-result ${cur.result.ok ? 'good' : 'soft'}`} data-testid="urgent-result">
                  <div className="evt-line">
                    <strong>{cur.result.ok ? '해냈다냥!' : '시간 초과라냥…'}</strong>
                    {cur.result.ok && <b>+{game.fmt(cur.result.coins)} 코인</b>}
                  </div>
                  <p className="evt-note">
                    {cur.result.ok
                      ? o.cheer + ` · 피버 ${EVENT_TUNING.urgentFeverCutMs / 1000}초 단축`
                      : `${o.taps}번 중 ${cur.result.taps}번 두드렸다냥`}
                  </p>
                  <GuideLink source="urgent" />
                </div>
              ) : (
                <>
                  <div className="evt-progress" aria-hidden>
                    <i style={{ width: `${(cur.taps / o.taps) * 100}%` }} />
                  </div>
                  <button className="evt-stool" data-testid="urgent-tap" onClick={() => game.events.tapUrgent()}>
                    <span aria-hidden>🪑</span>
                    <b>{left}번 더!</b>
                  </button>
                  <small className="evt-hint">{o.seconds}초 안에 스툴을 {o.taps}번 두드려 달라냥</small>
                </>
              )}
            </div>
          </div>
        )
      })()}
    </div>
  )
}
