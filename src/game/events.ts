/**
 * 여권사진 미니 퀴즈 · 긴급 손님 이벤트 모듈
 *
 * - 45~75초 간격으로 랜덤 이벤트(첫 사진 3장을 찍어 온보딩을 마친 뒤 활성화)
 * - 여권사진 규정 O/X · 3지선다 퀴즈 15문항 (외교부 여권안내 「여권 사진」 규정 기준)
 * - 정답: 현재 탭 단가 × 8~12 코인 + 피버 쿨다운 8초 단축 + 칭찬 토스트
 * - 오답: 위로 코인 × 2 + 실제 규정 한 줄 + 연화사진관 현장 팁
 * - 긴급 손님: 10초 안에 스툴 탭 5회(단체는 6회) → 대박 보너스(단가 × 14~22) + 피버 15초 단축
 *
 * 이 파일은 게임 상태를 직접 만지지 않는다. 엔진이 넘긴 host 콜백으로만 보상한다.
 * 효과음은 오디오 패치 이전/이후 모두에 있는 sfx 메서드(coin·levelup·deny·fever·meow)만 쓴다.
 */

import { sfx } from './audio'

export type EventKind = 'quiz' | 'urgent'

// ---------------------------------------------------------------- 퀴즈 문항

export interface QuizQuestion {
  id: string
  kind: 'ox' | 'choice'
  /** 고양이 말투 질문 */
  ask: string
  options: string[]
  /** 정답 index */
  answer: number
  /** 외교부 여권사진 규정 한 줄 */
  tip: string
  /** 연화사진관 현장 팁 (오답일 때 함께 보여 준다) */
  note: string
}

export const QUIZ: QuizQuestion[] = [
  {
    id: 'q01', kind: 'ox',
    ask: '여권사진은 3개월 안에 찍은 것만 쓴다냥?',
    options: ['O', 'X'], answer: 1,
    tip: '여권발급 신청일 전 6개월 이내에 촬영한 사진이어야 합니다.',
    note: '만료가 가까우면 6개월을 꼭 확인하라고 접수 때 먼저 여쭙는다냥.',
  },
  {
    id: 'q02', kind: 'ox',
    ask: '배경은 흰색, 테두리 없이 균일해야 한다냥?',
    options: ['O', 'X'], answer: 0,
    tip: '배경은 균일한 흰색이고 테두리와 그림자가 없어야 합니다.',
    note: '배경지에 주름 하나만 있어도 그림자가 진다냥. 그래서 펴서 붙인다냥.',
  },
  {
    id: 'q03', kind: 'choice',
    ask: '여권사진 크기는 몇 cm라냥?',
    options: ['3 × 4cm', '3.5 × 4.5cm', '5 × 7cm'], answer: 1,
    tip: '여권사진은 가로 3.5cm × 세로 4.5cm입니다.',
    note: '3×4는 반명함이라냥. 여권 창구에서 반려되는 1순위 실수다냥.',
  },
  {
    id: 'q04', kind: 'choice',
    ask: '정수리부터 턱까지 머리 길이는 얼마라냥?',
    options: ['2.5~3.0cm', '3.2~3.6cm', '3.8~4.2cm'], answer: 1,
    tip: '머리 길이(정수리부터 턱까지)는 3.2~3.6cm 사이여야 합니다.',
    note: '머리카락을 뺀 정수리부터 잰다냥. 우리는 자로 한 번 더 확인한다냥.',
  },
  {
    id: 'q05', kind: 'ox',
    ask: '앞머리가 눈썹을 살짝 가려도 괜찮다냥?',
    options: ['O', 'X'], answer: 1,
    tip: '앞머리로 눈썹과 눈을 가리면 안 되고, 옆머리로 귀를 가려도 안 됩니다.',
    note: '가위 대신 핀으로만 정리해 드린다냥. 머리 모양은 그대로 살린다냥.',
  },
  {
    id: 'q06', kind: 'ox',
    ask: '귀는 머리카락으로 가려도 된다냥?',
    options: ['O', 'X'], answer: 1,
    tip: '두 귀가 드러나 얼굴 윤곽이 뚜렷해야 합니다. (선천적으로 정면에서 귀가 보이지 않는 경우는 예외)',
    note: '긴 머리는 귀 뒤로 한 번 넘겨 드리면 끝이다냥.',
  },
  {
    id: 'q07', kind: 'choice',
    ask: '표정은 어떻게 지어야 하냥?',
    options: ['활짝 웃기', '입 다물고 무표정', '윙크 한 번'], answer: 1,
    tip: '입은 다물고 치아가 보이지 않는 무표정이어야 합니다.',
    note: '웃는 사진은 예쁘지만 여권에서는 반려된다냥. 미안하다냥.',
  },
  {
    id: 'q08', kind: 'ox',
    ask: '치아가 살짝 보이게 웃는 건 괜찮다냥?',
    options: ['O', 'X'], answer: 1,
    tip: '치아가 보이거나 미소 지은 사진은 사용할 수 없습니다.',
    note: '입을 다물어도 입꼬리가 올라가면 다시 찍는다냥. 그게 안전하다냥.',
  },
  {
    id: 'q09', kind: 'ox',
    ask: '컬러렌즈나 색안경은 끼고 찍어도 된다냥?',
    options: ['O', 'X'], answer: 1,
    tip: '미용·컬러·서클렌즈, 색이 들어간 안경, 선글라스는 착용할 수 없습니다.',
    note: '렌즈는 빼고 오시라고 예약 안내에 꼭 적어 둔다냥.',
  },
  {
    id: 'q10', kind: 'ox',
    ask: '안경은 무조건 벗고 찍어야 한다냥?',
    options: ['O', 'X'], answer: 1,
    tip: '일상에서 늘 쓰는 안경은 착용할 수 있습니다. 다만 렌즈에 빛 반사가 없고 안경테가 눈을 가리지 않아야 하며, 뿔테는 가급적 피합니다.',
    note: '반사는 조명 각도만 살짝 돌리면 잡힌다냥. 안경 쓴 얼굴 그대로 찍어 드린다냥.',
  },
  {
    id: 'q11', kind: 'choice',
    ask: '모자·머리띠·이어폰은 어떻게 하냥?',
    options: ['써도 된다', '쓰면 안 된다', '흰색만 된다'], answer: 1,
    tip: '모자·머리띠·머리 덮개와 무선 이어폰은 착용할 수 없습니다. (종교·의학적 사유의 머리덮개는 얼굴 전체 노출 조건으로 허용)',
    note: '액세서리는 벗고 찍는 게 가장 빠르다냥. 반지는 사진에 거의 안 나온다냥.',
  },
  {
    id: 'q12', kind: 'ox',
    ask: '얼굴 윤곽을 슬림하게 보정해도 된다냥?',
    options: ['O', 'X'], answer: 1,
    tip: '사진 편집 프로그램·필터·AI로 임의 보정하거나 합성한 사진은 사용할 수 없습니다.',
    note: '우리는 얼굴은 그대로, 잡티와 조명만 손본다냥. 규정 안에서 예쁘게다냥.',
  },
  {
    id: 'q13', kind: 'ox',
    ask: '일반 종이에 프린트한 사진도 된다냥?',
    options: ['O', 'X'], answer: 1,
    tip: '인화지(유광 또는 무광)에 인화한 선명한 사진이어야 하며 300DPI를 권장합니다.',
    note: '집 프린터 출력물은 접수에서 걸린다냥. 인화는 사진관에서다냥.',
  },
  {
    id: 'q14', kind: 'choice',
    ask: '어깨선은 어떻게 나와야 하냥?',
    options: ['한쪽 어깨만', '수평으로 정면', '비스듬히 옆모습'], answer: 1,
    tip: '상반신은 어깨까지만 나오고, 얼굴과 어깨는 정면을 향해 수평이어야 합니다.',
    note: '어깨가 기울면 머리도 기운다냥. 의자 높이부터 맞춘다냥.',
  },
  {
    id: 'q15', kind: 'ox',
    ask: '아기 고양이도 기준이 똑같다냥?',
    options: ['O', 'X'], answer: 0,
    tip: '영·유아도 기준이 같습니다. 다만 36개월 이하는 입을 조금 벌리는 것이 허용됩니다.',
    note: '아기 사진은 보호자 손이 안 나오게 하는 게 제일 어렵다냥.',
  },
]

// ---------------------------------------------------------- 긴급 손님 이벤트

export interface UrgentOrder {
  id: string
  /** 배너 제목 */
  title: string
  /** 손님이 뛰어 들어오며 하는 말 */
  call: string
  /** 성공에 필요한 스툴 탭 수 */
  taps: number
  /** 제한 시간(초) */
  seconds: number
  /** 보너스 배율(현재 탭 단가 기준) */
  rewardMin: number
  rewardMax: number
  /** 성공 토스트 부제 */
  cheer: string
}

export const URGENT: UrgentOrder[] = [
  {
    id: 'u01', title: '급행 여권사진', call: '내일 출국이라냥! 급행 여권사진 부탁한다냥!',
    taps: 5, seconds: 10, rewardMin: 14, rewardMax: 18,
    cheer: '출국 D-1 · 당일 인화로 무사히 넘겼다냥',
  },
  {
    id: 'u02', title: '비자 인터뷰', call: '한 시간 뒤 비자 인터뷰라냥! 5×5 비자사진 두 장 급히!',
    taps: 5, seconds: 10, rewardMin: 16, rewardMax: 20,
    cheer: '비자 규격까지 한 번에 · 인터뷰 잘 보러 갔다냥',
  },
  {
    id: 'u03', title: '온라인 재발급 마감', call: '여권 재발급 온라인 신청, 마감 5분 전이라냥! 413×531 파일로!',
    taps: 5, seconds: 10, rewardMin: 15, rewardMax: 19,
    cheer: '온라인 규격 파일까지 척척 · 마감 1분 전 접수 성공',
  },
  {
    id: 'u04', title: '단체 여권 촬영', call: '수학여행 단체 여권 촬영이냥! 여덟 냥이가 버스에서 내렸다냥!',
    taps: 6, seconds: 10, rewardMin: 20, rewardMax: 24,
    cheer: '여덟 냥이 연속 촬영 · 사진관이 들썩였다냥',
  },
]

// ---------------------------------------------------------------- 튜닝 상수

export const EVENT_TUNING = {
  /** 첫 이벤트까지 기다리는 시간(초) */
  intervalMin: 45,
  intervalMax: 75,
  /** 온보딩(첫 3장) 이후 활성화 */
  unlockPhotos: 3,
  /** 정답 보너스 배율 */
  quizRewardMin: 8,
  quizRewardMax: 12,
  /** 오답 위로 코인 배율 */
  wrongRewardMult: 2,
  /** 정답 시 피버 쿨다운 단축(ms) */
  quizFeverCutMs: 8000,
  /** 긴급 성공 시 피버 쿨다운 단축(ms) */
  urgentFeverCutMs: 15000,
  /** 퀴즈를 그냥 두면 닫히는 시간(초) */
  quizTimeoutSec: 25,
  /** 정답/오답 결과를 보여 주는 시간(초) */
  quizResultSec: 12,
  /** 긴급 성공/실패 결과를 보여 주는 시간(초) — 결과 카드의 여권 가이드 링크를 누를 여유 */
  urgentResultSec: 6,
  /** 이벤트가 퀴즈일 확률 */
  quizChance: 0.55,
} as const

// ------------------------------------------------------------------ 상태

export interface QuizResult {
  picked: number
  correct: boolean
  coins: number
}

export interface ActiveQuiz {
  q: QuizQuestion
  msLeft: number
  result: QuizResult | null
  resultMs: number
}

export interface UrgentResult {
  ok: boolean
  coins: number
  taps: number
}

export interface ActiveUrgent {
  order: UrgentOrder
  taps: number
  msLeft: number
  result: UrgentResult | null
  resultMs: number
}

export interface EventHost {
  /** 현재 탭 단가 */
  tapValue(): number
  muted(): boolean
  /** 지금까지 찍은 사진 수(온보딩 판정) */
  photos(): number
  /** 코인 지급 — 엔진이 코인·플로팅 텍스트·파티클까지 처리한다 */
  grant(coins: number, kind: 'quiz-right' | 'quiz-wrong' | 'urgent'): void
  toast(title: string, sub?: string): void
  /** 피버 쿨다운을 ms 만큼 앞당긴다 */
  cutFever(ms: number): void
  /** 누적 기록 저장 */
  record(kind: 'correct' | 'wrong' | 'urgent'): void
}

const randRange = (min: number, max: number, rand: () => number) => min + rand() * (max - min)

export class EventDirector {
  /** 진행 중인 퀴즈 (없으면 null) */
  quiz: ActiveQuiz | null = null
  /** 진행 중인 긴급 손님 (없으면 null) */
  urgent: ActiveUrgent | null = null
  /** 다음 이벤트까지 남은 시간(초) */
  timer = 0
  /** 지금까지 열린 이벤트 수 */
  opened = 0
  /** 정답 수 · 오답 수 · 긴급 응대 성공 수 */
  correct = 0
  wrong = 0
  urgentDone = 0

  private host: EventHost
  private rand: () => number
  private unlocked = false
  private lastQuizId = ''
  private lastUrgentId = ''

  constructor(host: EventHost, rand: () => number = Math.random) {
    this.host = host
    this.rand = rand
    this.timer = randRange(EVENT_TUNING.intervalMin, EVENT_TUNING.intervalMax, rand)
  }

  get busy() {
    return !!(this.quiz || this.urgent)
  }

  /** 남은 시간을 사람이 읽는 문구로 */
  get countdown() {
    return Math.ceil(this.timer)
  }

  /** 저장된 상태에서 기록만 복원 */
  hydrate(stats: { correct?: number; wrong?: number; urgent?: number }) {
    this.correct = Math.max(0, Number(stats.correct) || 0)
    this.wrong = Math.max(0, Number(stats.wrong) || 0)
    this.urgentDone = Math.max(0, Number(stats.urgent) || 0)
  }

  reset() {
    this.quiz = null
    this.urgent = null
    this.opened = 0
    this.correct = 0
    this.wrong = 0
    this.urgentDone = 0
    this.timer = randRange(EVENT_TUNING.intervalMin, EVENT_TUNING.intervalMax, this.rand)
  }

  /** 매 프레임 — 엔진 update() 가 dt(초)를 넘긴다 */
  update(dt: number) {
    const dms = Math.max(0, dt * 1000)
    if (this.quiz) {
      if (this.quiz.result) {
        this.quiz.resultMs -= dt
        if (this.quiz.resultMs <= 0) this.closeQuiz()
      } else {
        this.quiz.msLeft -= dms
        if (this.quiz.msLeft <= 0) {
          this.host.toast('퀴즈는 다음에 다시 물어본다냥', '여권 규정은 그때 알려주겠다냥')
          this.closeQuiz()
        }
      }
      return
    }
    if (this.urgent) {
      if (this.urgent.result) {
        this.urgent.resultMs -= dt
        if (this.urgent.resultMs <= 0) this.closeUrgent()
      } else {
        this.urgent.msLeft -= dms
        if (this.urgent.msLeft <= 0) this.failUrgent()
      }
      return
    }
    if (!this.unlocked) {
      if (this.host.photos() < EVENT_TUNING.unlockPhotos) return
      this.unlocked = true
    }
    this.timer -= dt
    if (this.timer <= 0) {
      this.start()
      this.timer = randRange(EVENT_TUNING.intervalMin, EVENT_TUNING.intervalMax, this.rand)
    }
  }

  /** 이벤트 하나 시작 — kind 를 비우면 퀴즈/긴급 중 랜덤 */
  start(kind?: EventKind) {
    if (this.busy) return false
    const pick = kind ?? (this.rand() < EVENT_TUNING.quizChance ? 'quiz' : 'urgent')
    this.opened += 1
    if (pick === 'quiz') {
      let q = QUIZ[Math.floor(this.rand() * QUIZ.length) % QUIZ.length]
      // 바로 앞 문항이 또 나오지 않게 한 칸 옆으로
      if (QUIZ.length > 1 && q.id === this.lastQuizId) q = QUIZ[(QUIZ.indexOf(q) + 1) % QUIZ.length]
      this.lastQuizId = q.id
      this.quiz = { q, msLeft: EVENT_TUNING.quizTimeoutSec * 1000, result: null, resultMs: 0 }
      if (!this.host.muted()) sfx.meow(this.host.muted())
      return true
    }
    let order = URGENT[Math.floor(this.rand() * URGENT.length) % URGENT.length]
    if (URGENT.length > 1 && order.id === this.lastUrgentId) order = URGENT[(URGENT.indexOf(order) + 1) % URGENT.length]
    this.lastUrgentId = order.id
    this.urgent = {
      order,
      taps: 0,
      msLeft: order.seconds * 1000,
      result: null,
      resultMs: 0,
    }
    if (!this.host.muted()) sfx.fever(this.host.muted())
    this.host.toast('긴급 손님! ' + order.title, order.call)
    return true
  }

  /** 퀴즈 답 선택 */
  answer(index: number) {
    const cur = this.quiz
    if (!cur || cur.result) return null
    const correct = index === cur.q.answer
    const tap = Math.max(1, this.host.tapValue())
    const coins = correct
      ? Math.round(tap * randRange(EVENT_TUNING.quizRewardMin, EVENT_TUNING.quizRewardMax, this.rand))
      : tap * EVENT_TUNING.wrongRewardMult
    cur.result = { picked: index, correct, coins }
    cur.resultMs = EVENT_TUNING.quizResultSec
    this.host.grant(coins, correct ? 'quiz-right' : 'quiz-wrong')
    if (correct) {
      this.correct += 1
      this.host.record('correct')
      this.host.cutFever(EVENT_TUNING.quizFeverCutMs)
      sfx.levelup(this.host.muted())
      this.host.toast('정답이라냥! 여권사진 박사다냥', `단가 ×${Math.round(coins / tap)} · +${coins.toLocaleString('ko-KR')} 코인 · 피버 ${EVENT_TUNING.quizFeverCutMs / 1000}초 단축`)
    } else {
      this.wrong += 1
      this.host.record('wrong')
      sfx.deny(this.host.muted())
      this.host.toast('아깝다냥! 규정 하나만 더 외우자냥', `위로 코인 +${coins.toLocaleString('ko-KR')} · ${cur.q.tip}`)
    }
    return cur.result
  }

  /** 긴급 손님 — 스툴을 톡톡 두드린다 */
  tapUrgent() {
    const cur = this.urgent
    if (!cur || cur.result) return null
    cur.taps += 1
    if (!this.host.muted()) sfx.shutter(this.host.muted())
    if (cur.taps < cur.order.taps) return null
    const tap = Math.max(1, this.host.tapValue())
    const coins = Math.round(tap * randRange(cur.order.rewardMin, cur.order.rewardMax, this.rand))
    cur.result = { ok: true, coins, taps: cur.taps }
    cur.resultMs = EVENT_TUNING.urgentResultSec
    this.urgentDone += 1
    this.host.record('urgent')
    this.host.grant(coins, 'urgent')
    this.host.cutFever(EVENT_TUNING.urgentFeverCutMs)
    sfx.fanfare(this.host.muted())
    this.host.toast('긴급 응대 성공! ' + cur.order.title, `${cur.order.cheer} · +${coins.toLocaleString('ko-KR')} 코인`)
    return cur.result
  }

  private failUrgent() {
    const cur = this.urgent
    if (!cur || cur.result) return
    cur.result = { ok: false, coins: 0, taps: cur.taps }
    cur.resultMs = EVENT_TUNING.urgentResultSec
    sfx.deny(this.host.muted())
    this.host.toast('시간 초과라냥… 손님이 다른 사진관으로 갔다냥', '다음엔 스툴을 더 빨리 두드려 달라냥')
  }

  closeQuiz() {
    this.quiz = null
  }

  closeUrgent() {
    this.urgent = null
  }

  /** 지금 떠 있는 이벤트를 닫는다(배너의 ✕) */
  dismiss() {
    if (this.quiz) this.closeQuiz()
    if (this.urgent) this.closeUrgent()
  }
}
