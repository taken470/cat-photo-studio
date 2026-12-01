import type { ComboFx } from '../game/engine'

/** 콤보 배지가 화면에 머무는 시간 — CSS 애니메이션 길이와 맞춘다 */
export const COMBO_BADGE_MS = 1400

/**
 * 연속 탭 콤보 배지 — `🔥 5 COMBO!`
 * engine 이 촬영마다 comboSeq 를 올리고 comboFx 를 남기면, 여기서 잠깐 띄웠다 지운다.
 * 5·10콤보처럼 보너스가 붙은 촬영은 보너스 코인과 비율을 함께 보여 준다.
 * (App 이 0.16초마다 다시 그리므로 남은 시간만 계산하면 타이머 없이 사라진다)
 */
export default function ComboBadge({ fx }: { fx: ComboFx | null }) {
  const alive = !!fx && Date.now() - fx.at < COMBO_BADGE_MS
  return (
    <div className="combo-layer" aria-hidden>
      {alive && fx && (
        <div
          className={`combo-badge ${fx.bonus > 0 ? 'bonus' : ''}`}
          key={fx.seq}
          data-testid="combo-badge"
          data-combo={fx.n}
          data-bonus={fx.bonus}
        >
          <strong>🔥 {fx.n} COMBO!</strong>
          {fx.bonus > 0 && (
            <span data-testid="combo-bonus">
              보너스 +{fx.bonus.toLocaleString('ko-KR')} · +{Math.round(fx.pct * 100)}%
            </span>
          )}
        </div>
      )}
    </div>
  )
}
