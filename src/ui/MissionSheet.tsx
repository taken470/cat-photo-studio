import { MISSION_META, MISSIONS_PER_SET, missionHint, missionTitle, type Mission } from '../game/missions'

const won = (n: number) => n.toLocaleString('ko-KR')

/**
 * 오늘의 사진관 미션 시트 — 세 미션의 진행도와 [보상 받기] 버튼.
 * 세 개를 모두 받으면 engine 이 새 세트로 바꾸고, 목록이 그 자리에서 갱신된다.
 */
export default function MissionSheet({
  open,
  round,
  missions,
  claimedCount,
  onClose,
  onClaim,
}: {
  open: boolean
  round: number
  missions: Mission[]
  claimedCount: number
  onClose: () => void
  onClaim: (id: string) => void
}) {
  if (!open) return null
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <section
        className="sheet mission-sheet"
        data-testid="mission-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grab" />
        <header className="sheet-head">
          <h2>오늘의 사진관 미션</h2>
          <button className="icon-btn sm" onClick={onClose} aria-label="닫기">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="sheet-body">
          <div className="mission-round" data-testid="mission-round" data-round={round}>
            <b>🎯 {round}번째 미션 세트</b>
            <span>
              {claimedCount}/{MISSIONS_PER_SET} 수령 · 세 가지를 모두 받으면 새 미션이 도착합니다
            </span>
          </div>

          <ul className="mission-list">
            {missions.map((m) => {
              const done = m.progress >= m.goal
              const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.goal)) * 100))
              return (
                <li
                  key={m.id}
                  className={`mission-card ${m.claimed ? 'claimed' : done ? 'done' : ''}`}
                  data-testid="mission-card"
                  data-kind={m.kind}
                  data-id={m.id}
                >
                  <div className="mission-ico" aria-hidden>{MISSION_META[m.kind].icon}</div>
                  <div className="mission-main">
                    <strong>{missionTitle(m)}</strong>
                    <small>{missionHint(m.kind)}</small>
                    <div className="mission-bar" aria-hidden>
                      <i style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mission-meta">
                      <span data-testid="mission-progress">
                        {Math.min(m.progress, m.goal)} / {m.goal}
                      </span>
                      <b>+{won(m.reward)} 코인</b>
                    </div>
                  </div>
                  {m.claimed ? (
                    <i className="mission-stamp" data-testid="mission-claimed">수령 완료</i>
                  ) : (
                    <button
                      type="button"
                      className="buy mission-claim"
                      data-testid="mission-claim"
                      data-id={m.id}
                      disabled={!done}
                      onClick={() => onClaim(m.id)}
                    >
                      {done ? '보상 받기' : '진행 중'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>

          <p className="note">
            진행도는 이 기기에 자동 저장됩니다. 날짜가 바뀌면 새 미션 세트가 도착하고, 한 세트의 보상을 모두 받아도 바로 다음 세트가 열립니다.
          </p>
        </div>
      </section>
    </div>
  )
}
