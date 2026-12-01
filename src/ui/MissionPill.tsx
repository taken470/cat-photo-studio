/**
 * 오늘의 미션 알약 — 도크 바로 위 왼쪽에 붙는 작은 버튼.
 * 누르면 미션 시트가 열리고, 받을 보상이 있으면 초록빛으로 반짝인다.
 */
export default function MissionPill({
  done,
  total,
  claimable,
  onOpen,
}: {
  done: number
  total: number
  claimable: number
  onOpen: () => void
}) {
  const ready = claimable > 0
  return (
    <button
      type="button"
      className={`mission-pill ${ready ? 'ready' : ''}`}
      data-testid="mission-pill"
      data-done={done}
      data-claimable={claimable}
      aria-label={`오늘의 미션 ${done}/${total}${ready ? ` · 보상 ${claimable}개 기다리는 중` : ''}`}
      onClick={onOpen}
    >
      <span className="mission-pill-ico" aria-hidden>🎯</span>
      <b>미션 {done}/{total}</b>
      {ready && (
        <i className="mission-pill-badge" data-testid="mission-ready">
          보상 {claimable}
        </i>
      )}
    </button>
  )
}
