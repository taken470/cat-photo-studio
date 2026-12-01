export type Rarity = 'common' | 'rare' | 'vip'

export interface Species {
  id: string
  name: string
  rarity: Rarity
  weight: number
  reward: number
  fur: string
  furDark: string
  patch: string
  ear: string
  nose: string
  eye: string
  pattern: 'tabby' | 'calico' | 'plain' | 'tuxedo' | 'siamese' | 'spots' | 'fluff' | 'black'
  fluff: number
  special?: 'crown' | 'shades'
  requests: string[]
  dexNote: string
}

export const SPECIES: Species[] = [
  {
    id: 'cheese', name: '치즈냥', rarity: 'common', weight: 16, reward: 3,
    fur: '#F7C26B', furDark: '#DFA34A', patch: '#FFF0CE', ear: '#F7B793', nose: '#E98A80', eye: '#4C8A57',
    pattern: 'tabby', fluff: 0.3,
    requests: ['여권사진 부탁해요!', '여권 빨리 주라냥', '오늘 잘 나와야 하는디냥'],
    dexNote: '동네 사진관 단골 1호. 사진 찍을 때마다 꼬리를 살랑살랑 흔든다.',
  },
  {
    id: 'calico', name: '삼색냥', rarity: 'common', weight: 12, reward: 4,
    fur: '#FFF7EE', furDark: '#F0E3D4', patch: '#F2A45C', ear: '#F6C3A8', nose: '#E98A80', eye: '#7A8B4F',
    pattern: 'calico', fluff: 0.4,
    requests: ['삼색이라 빛을 잘 받아야 한다냥', '세 가지 색이 다 나오게 찍어달라냥'],
    dexNote: '흰 털에 주황과 검정 패치. 액자에 걸면 인생샷이 된다.',
  },
  {
    id: 'russian', name: '러시안블루', rarity: 'rare', weight: 12, reward: 7,
    fur: '#A8B6C4', furDark: '#8B9BAB', patch: '#C7D2DC', ear: '#B5AAB4', nose: '#8E9AA5', eye: '#79B36F',
    pattern: 'plain', fluff: 0.35,
    requests: ['조용히, 우아하게 찍어 주세요', '빛이 은은했으면 좋겠다냥'],
    dexNote: '은빛 블루 털과 초록 눈. 사진관에서 가장 차분한 손님.',
  },
  {
    id: 'tuxedo', name: '턱시도냥', rarity: 'common', weight: 13, reward: 4,
    fur: '#3B3A44', furDark: '#2A2932', patch: '#F8F4EC', ear: '#4A4956', nose: '#E39A9A', eye: '#D9C160',
    pattern: 'tuxedo', fluff: 0.3,
    requests: ['턱시도 입은 것처럼 멋지게!', '정장 사진 한 장 부탁한다냥'],
    dexNote: '가슴의 하얀 셔츠가 자랑. 언제나 정장 차림.',
  },
  {
    id: 'scottish', name: '스코티시폴드', rarity: 'rare', weight: 11, reward: 8,
    fur: '#D9C7B2', furDark: '#C2AE97', patch: '#F1E5D4', ear: '#D3B9A6', nose: '#D79A93', eye: '#B9883F',
    pattern: 'plain', fluff: 0.55,
    requests: ['동그란 얼굴 나오게 찍어줘냥', '접힌 귀도 예쁘게 나오겠지?'],
    dexNote: '접힌 귀와 동글동글 얼굴. 보정 없이도 인형 같다.',
  },
  {
    id: 'siamese', name: '샴냥', rarity: 'rare', weight: 10, reward: 9,
    fur: '#F1E4D2', furDark: '#E0CDB4', patch: '#6A5348', ear: '#6A5348', nose: '#7E6152', eye: '#6DA7C4',
    pattern: 'siamese', fluff: 0.25,
    requests: ['얼굴이 진하게 나오게 부탁해냥', '파란 눈을 꼭 살려줘!'],
    dexNote: '얼굴과 발끝이 진한 샴. 파란 눈이 트레이드마크.',
  },
  {
    id: 'bengal', name: '뱅갈냥', rarity: 'rare', weight: 8, reward: 10,
    fur: '#E0A55F', furDark: '#C7863F', patch: '#6B4A2C', ear: '#D79B68', nose: '#C97C6E', eye: '#96A845',
    pattern: 'spots', fluff: 0.3,
    requests: ['야생미 철철 나게 찍어주라냥', '점박이 무늬 잘 보이게!'],
    dexNote: '표범 무늬에 광택 나는 털. 프로필 사진이 잘 어울린다.',
  },
  {
    id: 'persian', name: '페르시안', rarity: 'rare', weight: 7, reward: 11,
    fur: '#FBFAF6', furDark: '#E9E5DC', patch: '#F6E6DE', ear: '#F3D3C8', nose: '#E7A9A6', eye: '#C99A4E',
    pattern: 'fluff', fluff: 1,
    requests: ['털이 부스스해도 예쁘게 나와야 한다냥', '조명 따뜻하게 해줘요'],
    dexNote: '복슬복슬 장모에 납작 얼굴. 액자 속 주인공.',
  },
  {
    id: 'norwegian', name: '노르웨이숲', rarity: 'rare', weight: 6, reward: 12,
    fur: '#B98A5B', furDark: '#9A6E43', patch: '#E7D3B6', ear: '#B07F55', nose: '#C97C6E', eye: '#8FA35C',
    pattern: 'tabby', fluff: 1,
    requests: ['숲에서 온 손님이라냥. 크게 찍어줘', '장모라서 빗질부터 한다냥'],
    dexNote: '풍성한 갈색 장모. 사진관 앞에서 항상 빗질을 한다.',
  },
  {
    id: 'black', name: '까망냥', rarity: 'rare', weight: 8, reward: 9,
    fur: '#383640', furDark: '#2A2831', patch: '#4A4754', ear: '#403E4A', nose: '#8F7E85', eye: '#E7C95C',
    pattern: 'black', fluff: 0.3,
    requests: ['까맣게 나와도 괜찮다냥', '눈이 잘 보이게만 찍어줘'],
    dexNote: '칠흑 같은 털에 노란 눈. 흰 배경지에서 특히 잘 산다.',
  },
  {
    id: 'vip_crown', name: '왕관 VIP냥', rarity: 'vip', weight: 3, reward: 26,
    fur: '#FBF3E6', furDark: '#EBDCC6', patch: '#F4CFD4', ear: '#F5C8CE', nose: '#E29AA8', eye: '#7E9FD6',
    pattern: 'plain', fluff: 0.6,
    special: 'crown',
    requests: ['본냥은 VIP라냥. 최고급으로!', '왕관이 잘 나오게 찍어라냥'],
    dexNote: '왕관을 쓴 사진관의 큰손. 한 장에 왕관 값이 붙는다.',
  },
  {
    id: 'vip_shades', name: '선글라스냥', rarity: 'vip', weight: 3, reward: 30,
    fur: '#9AA7B4', furDark: '#7D8B99', patch: '#C3CDD7', ear: '#A4979E', nose: '#8B98A3', eye: '#4E7C84',
    pattern: 'plain', fluff: 0.35,
    special: 'shades',
    requests: ['쿨하게 찍어달라냥. 선글라스 필수!', '인생샷 각이다냥'],
    dexNote: '선글라스 쓴 쿨냥이. 프로필 사진이 늘 화보 같다.',
  },
]

export const speciesById = (id: string) => SPECIES.find((s) => s.id === id) || SPECIES[0]

export interface UpgradeTrack {
  key: 'cam' | 'light' | 'zone' | 'decor'
  name: string
  icon: string
  levels: { name: string; desc: string; cost: number }[]
}

export const TRACKS: UpgradeTrack[] = [
  {
    key: 'cam', name: '카메라', icon: 'cam',
    levels: [
      { name: '스마트폰', desc: '일단 찍히긴 한다냥. 기본 단가 1배', cost: 0 },
      { name: '보급형 미러리스', desc: '셔터 맛이 산다! 사진 단가 2.2배', cost: 70 },
      { name: '풀프레임', desc: '보케가 예술. 사진 단가 4.5배', cost: 520 },
      { name: '중형 카메라', desc: '매거진 화보급. 사진 단가 9배', cost: 2600 },
    ],
  },
  {
    key: 'light', name: '조명', icon: 'light',
    levels: [
      { name: '자연광', desc: '창가 햇살로 충분하다냥', cost: 0 },
      { name: '링 라이트', desc: '눈동자에 링이 반짝. 단가 1.6배', cost: 80 },
      { name: '소프트박스', desc: '스튜디오 감성 완성. 단가 2.4배', cost: 520 },
    ],
  },
  {
    key: 'zone', name: '포토존', icon: 'zone',
    levels: [
      { name: '여권 부스', desc: '배경지 한 장이면 충분', cost: 0 },
      { name: '증명실', desc: '배경지 추가 + 소품. 단가 1.5배', cost: 200 },
      { name: '프로필실', desc: '소파와 화보 조명까지. 단가 2.2배', cost: 1100 },
    ],
  },
  {
    key: 'decor', name: '인테리어', icon: 'decor',
    levels: [
      { name: '본연의 스튜디오', desc: '아직은 소박하다냥', cost: 0 },
      { name: '액자·화분', desc: '벽에 액자와 화분이 늘어난다', cost: 90 },
      { name: '카메라 선반·조명 가랜드', desc: '북적북적 사진관 완성! 탭 수익 +1', cost: 420 },
    ],
  },
]

export interface StaffDef {
  key: 'recep' | 'shooter' | 'retouch' | 'print'
  name: string
  role: string
  desc: string
  cost: number
  emojiHint: string
}

export const STAFF: StaffDef[] = [
  { key: 'recep', name: '접수냥', role: '접수', desc: '손님이 더 자주 들어온다냥 (+55% 입장)', cost: 140, emojiHint: 'headset' },
  { key: 'shooter', name: '촬영냥', role: '촬영', desc: '손님이 오면 알아서 찰칵! 방치 수익', cost: 320, emojiHint: 'camera' },
  { key: 'retouch', name: '보정냥', role: '보정', desc: '사진 단가 +25% (보정은 과학)', cost: 900, emojiHint: 'glasses' },
  { key: 'print', name: '인화냥', role: '인화', desc: '사진마다 코인 +2 보너스', cost: 2200, emojiHint: 'print' },
]

export interface BranchDef {
  name: string
  short: string
  cost: number
  mult: number
  desc: string
}

export const BRANCHES: BranchDef[] = [
  { name: '1호점 · 대화동', short: '본점', cost: 0, mult: 1, desc: '시작의 아기자기 사진관' },
  { name: '2호점 · 강남', short: '강남점', cost: 4500, mult: 1.8, desc: '영구 수익 1.8배 · 손님 몰림' },
  { name: '3호점 · 도쿄', short: '도쿄점', cost: 32000, mult: 2.8, desc: '영구 수익 2.8배 · 글로벌 냥이' },
  { name: '4호점 · 뉴욕', short: '뉴욕점', cost: 220000, mult: 4.4, desc: '영구 수익 4.4배 · 월드클래스' },
]

export interface ShopItem {
  id: string
  name: string
  desc: string
  price: string
  badge: string
  effect: string
  icon: 'pass' | 'gold' | 'frame' | 'backdrop'
}

export const SHOP: ShopItem[] = [
  { id: 'pass', name: '광고 제거 & 수익 2배 패스', desc: '하루 종일 두 배로 벌어들이는 패스', price: '₩3,300', badge: 'BEST', effect: '수익 2배 체험', icon: 'pass' },
  { id: 'gold', name: '전설의 황금 고양이 작가', desc: '황금빛 작가냥이 스튜디오를 거닌다', price: '₩8,800', badge: '전설', effect: '황금 작가냥 출근', icon: 'gold' },
  { id: 'frame', name: '프리미엄 액자 세트', desc: '벽이 갤러리처럼 바뀌는 액자 패키지', price: '₩4,400', badge: '인기', effect: '황금 액자 추가', icon: 'frame' },
  { id: 'backdrop', name: '시그니처 배경지 팩', desc: '그라데이션 배경지 3종이 추가된다', price: '₩5,500', badge: 'NEW', effect: '그라데이션 배경', icon: 'backdrop' },
]
