/**
 * 4단계 — 고양이 사진관 → 실제 일산 '연화사진관' 유입 연결
 *
 * 게임 안에서 여권 규격을 다루는 순간(퀴즈 정답/오답 결과, 긴급 손님 완료)과
 * 가게를 소개하는 순간(지점 확장·도감 하단)에만 조용히 링크를 놓는다.
 * 배너·팝업·강제 이동은 없다. 누르지 않아도 게임은 그대로다.
 *
 * - 링크는 모두 `https://yeonhwa-photo-guide.vercel.app/` 로 새 창에서 열린다.
 * - `utm_source=cat_game` + `utm_medium=<놓인 자리>` 로 어느 자리가 실제 유입을 만들었는지 남긴다.
 * - 이 기기에서 몇 번 나갔는지는 게임 저장소(localStorage, 상점 클릭 집계와 같은 저장)의
 *   `state.funnel` 에 함께 쌓인다. 서버로 보내지 않는다.
 */

/** 연화사진관 여권·비자 사진 규격 가이드 (민지가 만든 정적 사이트) */
export const GUIDE_ORIGIN = 'https://yeonhwa-photo-guide.vercel.app/'

/** 링크가 놓이는 자리 = utm_medium */
export type FunnelSource = 'quiz' | 'urgent' | 'branch' | 'dex'

export const FUNNEL_SOURCES: FunnelSource[] = ['quiz', 'urgent', 'branch', 'dex']

/** 안내 문구 — 결과 카드에는 규격 가이드로, 지점·도감에는 가게 소개로 */
export const FUNNEL_LABEL: Record<FunnelSource, string> = {
  quiz: '📸 진짜 여권사진 규격 보러가기 · 일산 연화사진관',
  urgent: '📸 진짜 여권사진 규격 보러가기 · 일산 연화사진관',
  branch: '규격 가이드 · 예약 보기',
  dex: '규격 · 예약 보기',
}

export function guideUrl(source: FunnelSource) {
  return `${GUIDE_ORIGIN}?utm_source=cat_game&utm_medium=${source}`
}

export function emptyFunnel(): Record<FunnelSource, number> {
  return { quiz: 0, urgent: 0, branch: 0, dex: 0 }
}

/** 저장된 값(예전 저장·깨진 값)을 안전한 숫자로 맞춘다 */
export function normalizeFunnel(raw: unknown): Record<FunnelSource, number> {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out = emptyFunnel()
  for (const k of FUNNEL_SOURCES) out[k] = Math.max(0, Math.floor(Number(src[k]) || 0))
  return out
}

export function funnelTotals(raw: unknown) {
  const f = normalizeFunnel(raw)
  return { ...f, total: f.quiz + f.urgent + f.branch + f.dex }
}
