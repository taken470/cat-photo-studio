/**
 * missions.ts — 오늘의 사진관 미션 (3개 세트 · 달성 · 보상 수령)
 *
 * · 외부 파일 0개 / 네트워크 0건 / 유료 요소 0건: 규칙과 수치만 담는 순수 모듈.
 * · 화면(App.tsx)과 게임 루프(engine.ts)는 이 파일의 함수만 부르고, 미션 데이터는
 *   SaveState.missions 로 localStorage 에 함께 저장된다(새로고침해도 진행도 유지).
 * · 진행도는 게임 이벤트로만 오른다:
 *     shots   ← 사진을 찍을 때
 *     fever   ← 피버 타임을 켤 때
 *     upgrade ← 업그레이드를 올릴 때
 *     species ← 도감에 새 손님이 등록될 때
 *     combo   ← 연속 촬영 콤보의 최고 기록
 *     earn    ← 코인을 벌 때(보상 수령분 제외)
 */

export type MissionKind = 'shots' | 'fever' | 'upgrade' | 'species' | 'combo' | 'earn'

export interface Mission {
  /** 세트 안에서 유일한 id — `${round}-${kind}` */
  id: string
  kind: MissionKind
  /** 목표 수치 */
  goal: number
  /** 지금까지의 진행도 (goal 을 넘지 않는다) */
  progress: number
  /** 보상 코인 */
  reward: number
  claimed: boolean
}

export interface MissionSave {
  /** 몇 번째 미션 세트인지 (1부터) */
  round: number
  /** 세트를 만든 날 (YYYY-MM-DD) — 날이 바뀌면 새 세트가 온다 */
  day: string
  /** 지금 세트의 미션 3개 */
  missions: Mission[]
  /** 이번 세트에서 보상을 받은 개수 */
  claimedCount: number
  /** 지금까지 받은 보상 개수 (누적) */
  totalClaimed: number
}

/** 한 세트에 들어가는 미션 수 */
export const MISSIONS_PER_SET = 3

export interface MissionMeta {
  icon: string
  /** 도크/알약에 쓰는 짧은 이름 */
  short: string
}

export const MISSION_META: Record<MissionKind, MissionMeta> = {
  shots: { icon: '📸', short: '촬영' },
  fever: { icon: '🔥', short: '피버' },
  upgrade: { icon: '🛠', short: '업그레이드' },
  species: { icon: '🐾', short: '새 손님' },
  combo: { icon: '⚡', short: '콤보' },
  earn: { icon: '🪙', short: '수익' },
}

export const MISSION_KINDS: MissionKind[] = ['shots', 'fever', 'upgrade', 'species', 'combo', 'earn']

/** 지점 단계별 목표치 — 0: 본점, 1: 강남, 2: 도쿄, 3: 뉴욕 */
const GOALS: Record<MissionKind, number[]> = {
  shots: [5, 7, 9, 11],
  fever: [1, 1, 2, 2],
  upgrade: [1, 2, 2, 3],
  species: [1, 1, 2, 2],
  combo: [3, 4, 5, 6],
  earn: [30, 80, 200, 450],
}

/** 기본 보상 — 지점 단계에 비례해 키운다 */
const BASE_REWARD: Record<MissionKind, number> = {
  shots: 24,
  fever: 40,
  upgrade: 34,
  species: 52,
  combo: 30,
  earn: 26,
}

export function missionTitle(m: Pick<Mission, 'kind' | 'goal'>): string {
  switch (m.kind) {
    case 'shots':
      return `사진 ${m.goal}장 찍기`
    case 'fever':
      return `피버 타임 ${m.goal}회 발동`
    case 'upgrade':
      return `업그레이드 ${m.goal}회`
    case 'species':
      return `새 손님 ${m.goal}종 만나기`
    case 'combo':
      return `${m.goal}콤보 달성`
    case 'earn':
      return `코인 ${m.goal.toLocaleString('ko-KR')} 벌기`
    default:
      return '미션'
  }
}

/** 미션 카드에 곁들이는 한 줄 설명 */
export function missionHint(kind: MissionKind): string {
  switch (kind) {
    case 'shots':
      return '촬영대에 앉은 손님을 톡톡 눌러 찰칵'
    case 'fever':
      return '상단 피버 버튼으로 30초 수익 2배'
    case 'upgrade':
      return '업그레이드 탭에서 장비를 한 단계'
    case 'species':
      return '처음 만난 손님은 도감에 기록됩니다'
    case 'combo':
      return '1.6초 안에 이어 찍으면 콤보가 쌓입니다'
    case 'earn':
      return '사진값·보너스로 코인을 모아 보세요'
  }
}

export function missionReward(kind: MissionKind, branchLv = 0): number {
  const lv = clampInt(branchLv, 0, 3)
  const raw = BASE_REWARD[kind] * (1 + lv * 1.1)
  return Math.max(5, Math.round(raw / 5) * 5)
}

function clampInt(v: number, lo: number, hi: number): number {
  const n = Math.floor(Number.isFinite(v) ? v : 0)
  return n < lo ? lo : n > hi ? hi : n
}

/** 사용자 기기 기준 오늘 날짜 (YYYY-MM-DD) */
export function todayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export interface MissionContext {
  branchLv?: number
  /** 지금까지 만난 손님 종 수 — 12종을 다 만났으면 '새 손님' 미션은 나오지 않는다 */
  dexCount?: number
  speciesTotal?: number
  /** 테스트·재현용 난수 */
  rng?: () => number
}

/**
 * 새 미션 세트를 뽑는다. '사진 찍기'는 항상 들어가고(누구나 달성 가능),
 * 나머지 둘은 피버·업그레이드·새 손님·콤보·수익 중에서 겹치지 않게 고른다.
 */
export function rollMissionSet(round: number, ctx: MissionContext = {}): Mission[] {
  const lv = clampInt(ctx.branchLv ?? 0, 0, 3)
  const rng = ctx.rng ?? Math.random
  const pool: MissionKind[] = ['fever', 'upgrade', 'species', 'combo', 'earn']
  if ((ctx.dexCount ?? 0) >= (ctx.speciesTotal ?? 12)) {
    const i = pool.indexOf('species')
    if (i >= 0) pool.splice(i, 1)
  }
  const picked: MissionKind[] = ['shots']
  while (picked.length < MISSIONS_PER_SET && pool.length > 0) {
    const i = Math.min(pool.length - 1, Math.floor(rng() * pool.length))
    picked.push(pool.splice(i, 1)[0])
  }
  return picked.map((kind) => ({
    id: `${round}-${kind}`,
    kind,
    goal: GOALS[kind][lv],
    progress: 0,
    reward: missionReward(kind, lv),
    claimed: false,
  }))
}

/** 새 저장(또는 초기화) 때 쓰는 첫 세트 */
export function createMissionSave(round = 1, ctx: MissionContext = {}): MissionSave {
  return {
    round,
    day: todayKey(),
    missions: rollMissionSet(round, ctx),
    claimedCount: 0,
    totalClaimed: 0,
  }
}

function isMissionKind(v: unknown): v is MissionKind {
  return typeof v === 'string' && (MISSION_KINDS as string[]).includes(v)
}

/**
 * 저장소에서 읽은(또는 예전 버전에서 넘어온) 미션 데이터를 지금 형식으로 맞춘다.
 * - 값이 없거나 망가졌으면 새 세트
 * - 날짜가 바뀌었으면 진행도를 버리고 새 세트(누적 수령 수는 유지)
 */
export function normalizeMissionSave(raw: unknown, ctx: MissionContext = {}): MissionSave {
  const o = (raw ?? {}) as Partial<MissionSave>
  const round = Math.max(1, clampInt(Number(o.round) || 1, 1, 9999))
  const totalClaimed = Math.max(0, clampInt(Number(o.totalClaimed) || 0, 0, 1e9))
  const missionsRaw = Array.isArray(o.missions) ? o.missions : []
  const valid =
    missionsRaw.length === MISSIONS_PER_SET &&
    missionsRaw.every((m) => !!m && isMissionKind((m as Mission).kind) && Number.isFinite((m as Mission).goal))
  const sameDay = typeof o.day === 'string' && o.day === todayKey()
  const day = sameDay ? (o.day as string) : todayKey()
  if (!valid || !sameDay) {
    // 날이 바뀌었거나 형식이 다르면 새 세트 — 단, 같은 날 새로고침으로 진행도를 잃지 않는다
    const next = createMissionSave(valid && !sameDay ? round + 1 : round, ctx)
    next.totalClaimed = totalClaimed
    return next
  }
  const missions: Mission[] = missionsRaw.map((m) => {
    const mm = m as Mission
    const goal = Math.max(1, clampInt(Number(mm.goal) || 1, 1, 1e9))
    const progress = clampInt(Number(mm.progress) || 0, 0, goal)
    return {
      id: typeof mm.id === 'string' && mm.id ? mm.id : `${round}-${mm.kind}`,
      kind: mm.kind,
      goal,
      progress: mm.claimed ? goal : progress,
      reward: Math.max(1, clampInt(Number(mm.reward) || 1, 1, 1e9)),
      claimed: mm.claimed === true,
    }
  })
  const claimedCount = clampInt(
    typeof o.claimedCount === 'number' && Number.isFinite(o.claimedCount)
      ? o.claimedCount
      : missions.filter((m) => m.claimed).length,
    0,
    MISSIONS_PER_SET,
  )
  return { round, day, missions, claimedCount, totalClaimed }
}

/** 미션 진행도 올리기 — 이번 호출로 새로 달성한 미션들을 돌려준다 */
export function bumpMissions(save: MissionSave, kind: MissionKind, amount = 1): Mission[] {
  const hit: Mission[] = []
  if (!Number.isFinite(amount) || amount <= 0) return hit
  for (const m of save.missions) {
    if (m.kind !== kind || m.claimed) continue
    if (m.progress >= m.goal) continue
    m.progress = Math.min(m.goal, m.progress + amount)
    if (m.progress >= m.goal) hit.push(m)
  }
  return hit
}

/** 최고 기록형(콤보) — 지금 값이 더 높을 때만 올린다 */
export function reachMission(save: MissionSave, kind: MissionKind, value: number): Mission[] {
  const hit: Mission[] = []
  if (!Number.isFinite(value)) return hit
  for (const m of save.missions) {
    if (m.kind !== kind || m.claimed) continue
    const next = Math.min(m.goal, Math.floor(value))
    if (next <= m.progress) continue
    m.progress = next
    if (m.progress >= m.goal) hit.push(m)
  }
  return hit
}

export interface MissionStatus {
  /** 달성한(진행도 = 목표) 미션 수 */
  done: number
  /** 지금 보상을 받을 수 있는 미션 수 */
  claimable: number
  /** 이번 세트에서 보상을 다 받았는지 */
  allClaimed: boolean
}

export function missionStatus(save: MissionSave): MissionStatus {
  const done = save.missions.filter((m) => m.progress >= m.goal).length
  const claimable = save.missions.filter((m) => m.progress >= m.goal && !m.claimed).length
  return { done, claimable, allClaimed: save.claimedCount >= MISSIONS_PER_SET }
}

/** 보상을 받을 수 있는 미션들 (표시 순서 유지) */
export function claimableMissions(save: MissionSave): Mission[] {
  return save.missions.filter((m) => m.progress >= m.goal && !m.claimed)
}

/**
 * 보상 수령 — 받은 코인을 돌려주고, 세 개를 다 받았으면 다음 세트로 넘긴다.
 * 넘어갔는지는 돌려주는 객체의 `next` 로 알린다.
 */
export function claimMission(
  save: MissionSave,
  id: string,
  ctx: MissionContext = {},
): { reward: number; next: MissionSave | null } | null {
  const m = save.missions.find((x) => x.id === id)
  if (!m || m.claimed || m.progress < m.goal) return null
  m.claimed = true
  save.claimedCount = Math.min(MISSIONS_PER_SET, save.claimedCount + 1)
  save.totalClaimed += 1
  const reward = m.reward
  if (save.claimedCount >= MISSIONS_PER_SET) {
    const next = createMissionSave(save.round + 1, ctx)
    next.totalClaimed = save.totalClaimed
    return { reward, next }
  }
  return { reward, next: null }
}
