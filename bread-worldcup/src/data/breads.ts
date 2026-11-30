export type BreadStatus = "verified" | "weak" | "shop-only";

export interface Bread {
  id: string;
  seed: number;
  name: string;
  shop: string;
  region: string;
  emoji: string;
  status: BreadStatus;
  /** 같은 종류끼리는 1라운드에서 만나지 않게 한다. 종류가 없으면 제약 없음. */
  kind?: string;
}

// 출처와 확인 상태는 docs/superpowers/specs/2026-11-30-bread-worldcup-design.md 의 표 기준.
// verified=가게·메뉴 확인, weak=출처 하나, shop-only=가게만 확인.
export const BREADS: readonly Bread[] = [
  { id: "b01", seed: 1, name: "뽀또바스크 샌드베이글", shop: "하츠베이커리", region: "성수", emoji: "🥯", kind: "bagel", status: "verified" },
  { id: "b02", seed: 2, name: "감자치즈 베이글", shop: "런던베이글뮤지엄", region: "안국", emoji: "🥯", kind: "bagel", status: "verified" },
  { id: "b03", seed: 3, name: "말차 맘모스", shop: "어글리베이커리", region: "망원", emoji: "🍰", kind: "mammoth", status: "verified" },
  { id: "b04", seed: 4, name: "소금빵(링 형태)", shop: "베통", region: "성수", emoji: "🥐", kind: "salt-bread", status: "shop-only" },
  { id: "b05", seed: 5, name: "기본 소금빵", shop: "자연도 소금빵", region: "익선/성수", emoji: "🥐", kind: "salt-bread", status: "verified" },
  { id: "b06", seed: 6, name: "쌀 베이글", shop: "투떰즈업", region: "망원", emoji: "🥯", kind: "bagel", status: "verified" },
  { id: "b07", seed: 7, name: "망고 샌드 베이글", shop: "후와후와", region: "망원", emoji: "🥯", kind: "bagel", status: "verified" },
  { id: "b08", seed: 8, name: "만겹 크로와상", shop: "레브두", region: "서울", emoji: "🥐", status: "verified" },
  { id: "b09", seed: 9, name: "하드 소금빵", shop: "아티스트 베이커리", region: "안국", emoji: "🥐", kind: "salt-bread", status: "verified" },
  { id: "b10", seed: 10, name: "팡도르", shop: "어니언", region: "안국/성수", emoji: "🎄", status: "verified" },
  { id: "b11", seed: 11, name: "잠봉뵈르", shop: "성심당", region: "대전", emoji: "🥪", status: "verified" },
  { id: "b12", seed: 12, name: "황치즈 피스타치오 맘모스", shop: "손수베이커리", region: "대전", emoji: "🍰", kind: "mammoth", status: "verified" },
  { id: "b13", seed: 13, name: "크렘소쿠니", shop: "파이가든", region: "대전", emoji: "🍰", status: "verified" },
  { id: "b14", seed: 14, name: "쌀 치즈 카스테라", shop: "하레하레", region: "대전", emoji: "🍰", status: "verified" },
  { id: "b15", seed: 15, name: "밀키 연유 마들렌", shop: "몽심", region: "대전", emoji: "🥛", kind: "madeleine", status: "weak" },
  { id: "b16", seed: 16, name: "쫀득 모찌빵", shop: "점선면", region: "대전", emoji: "🍡", status: "verified" },
  { id: "b17", seed: 17, name: "화덕 베이글", shop: "코끼리 베이글", region: "서울", emoji: "🥯", kind: "bagel", status: "verified" },
  { id: "b18", seed: 18, name: "소금빵", shop: "소하염전", region: "익선", emoji: "🥐", kind: "salt-bread", status: "verified" },
  { id: "b19", seed: 19, name: "소금빵", shop: "솔트24", region: "혜화", emoji: "🥐", kind: "salt-bread", status: "weak" },
  { id: "b20", seed: 20, name: "할라피뇨 치아바타", shop: "밀로밀", region: "망원", emoji: "🥖", status: "verified" },
  { id: "b21", seed: 21, name: "페이글", shop: "홍미당", region: "동교동", emoji: "🥯", kind: "bagel", status: "verified" },
  { id: "b22", seed: 22, name: "명란 바게트", shop: "쿄베이커리", region: "홍대", emoji: "🥖", kind: "baguette", status: "verified" },
  { id: "b23", seed: 23, name: "콘브레드", shop: "효자베이커리", region: "서촌", emoji: "🌽", status: "verified" },
  { id: "b24", seed: 24, name: "우유식빵", shop: "김진환제과점", region: "동교동", emoji: "🥛", kind: "shokupan", status: "verified" },
  { id: "b25", seed: 25, name: "가루쌀 맘모스", shop: "쟝블랑제리", region: "낙성대", emoji: "🍰", kind: "mammoth", status: "verified" },
  { id: "b26", seed: 26, name: "무화과 호밀빵", shop: "오월의 종", region: "이태원", emoji: "🍞", status: "verified" },
  { id: "b27", seed: 27, name: "앙버터", shop: "카페 쎄투", region: "을지로", emoji: "🧈", status: "verified" },
  { id: "b28", seed: 28, name: "레몬 글라세 마들렌", shop: "에뚜왈", region: "연남", emoji: "🧁", kind: "madeleine", status: "weak" },
  { id: "b29", seed: 29, name: "장발장이 훔친 빵", shop: "피터팬제과", region: "연희동", emoji: "🍞", status: "verified" },
  { id: "b30", seed: 30, name: "솔티카라멜 휘낭시에", shop: "정동문화사", region: "대전", emoji: "🧁", kind: "financier", status: "verified" },
  { id: "b31", seed: 31, name: "몽블랑", shop: "김영모과자점", region: "서울", emoji: "🍰", status: "verified" },
  { id: "b32", seed: 32, name: "버터케이크", shop: "태극당", region: "서울", emoji: "🍰", status: "verified" },
  { id: "b33", seed: 33, name: "사라다빵", shop: "나폴레옹과자점", region: "서울", emoji: "🥗", status: "verified" },
  { id: "b34", seed: 34, name: "밤식빵", shop: "리치몬드과자점", region: "서울", emoji: "🌰", kind: "shokupan", status: "verified" },
  { id: "b35", seed: 35, name: "생우유크림소금빵", shop: "콜드버터베이크샵", region: "대전", emoji: "🥐", kind: "salt-bread", status: "verified" },
  { id: "b36", seed: 36, name: "덩드레스", shop: "오븐브라더스", region: "대전", emoji: "🍰", status: "verified" },
  { id: "b37", seed: 37, name: "버터바", shop: "토우베이크하우스", region: "대전", emoji: "🧈", status: "verified" },
  { id: "b38", seed: 38, name: "에그타르트", shop: "목화제과", region: "대전", emoji: "🥧", kind: "egg-tart", status: "verified" },
  { id: "b39", seed: 39, name: "일본식 후르츠산도", shop: "베이커리킥", region: "대전", emoji: "🍓", status: "verified" },
  { id: "b40", seed: 40, name: "조각 케이크", shop: "땡큐베리머치", region: "대전", emoji: "🍰", status: "verified" },
  { id: "b41", seed: 41, name: "야채빵", shop: "이성당", region: "군산", emoji: "🥗", status: "verified" },
  { id: "b42", seed: 42, name: "공룡알빵", shop: "궁전제과", region: "광주", emoji: "🥚", status: "verified" },
  { id: "b43", seed: 43, name: "크림치즈빵", shop: "맘모스제과", region: "안동", emoji: "🧀", status: "verified" },
  { id: "b44", seed: 44, name: "수제 초코파이", shop: "풍년제과", region: "전주", emoji: "🍫", status: "verified" },
  { id: "b45", seed: 45, name: "통옥수수빵", shop: "삼송빵집", region: "대구", emoji: "🌽", status: "weak" },
  { id: "b46", seed: 46, name: "슈크림빵", shop: "옵스", region: "부산", emoji: "🍮", status: "verified" },
  { id: "b47", seed: 47, name: "쌀베이글 잠봉뵈르 샌드위치", shop: "비머스트", region: "대전", emoji: "🥯", kind: "bagel", status: "weak" },
  { id: "b48", seed: 48, name: "마늘바게트", shop: "만동제과", region: "연남/강릉", emoji: "🥖", kind: "baguette", status: "verified" },
  { id: "b49", seed: 49, name: "마늘빵", shop: "봉브레드", region: "속초", emoji: "🧄", status: "verified" },
  { id: "b50", seed: 50, name: "리본 페이스트리", shop: "로로네베이커리", region: "대전", emoji: "🍞", status: "weak" },
  { id: "b51", seed: 51, name: "소금빵", shop: "안스베이커리", region: "인천", emoji: "🥐", kind: "salt-bread", status: "verified" },
  { id: "b52", seed: 52, name: "호두양파베이글", shop: "함스브로트 과자점", region: "쌍문동", emoji: "🥯", kind: "bagel", status: "weak" },
  { id: "b53", seed: 53, name: "휘낭시에", shop: "이스터서울", region: "용산", emoji: "🧁", kind: "financier", status: "verified" },
  { id: "b54", seed: 54, name: "야키소바빵", shop: "아오이토리", region: "서교동", emoji: "🍜", status: "verified" },
  { id: "b55", seed: 55, name: "말차 메론빵", shop: "도쿄팡야", region: "신사동", emoji: "🍈", status: "verified" },
  { id: "b56", seed: 56, name: "에그타르트", shop: "에낭", region: "잠실", emoji: "🥧", kind: "egg-tart", status: "verified" },
  { id: "b57", seed: 57, name: "솔티드 갓버터식빵", shop: "스탠다드브레드", region: "서울", emoji: "🧈", kind: "shokupan", status: "verified" },
  { id: "b58", seed: 58, name: "마왕파이", shop: "베비에르", region: "광주", emoji: "🥧", status: "verified" },
  { id: "b59", seed: 59, name: "크림치즈 바게트", shop: "코롬방제과", region: "목포", emoji: "🥖", kind: "baguette", status: "verified" },
  { id: "b60", seed: 60, name: "오로지 바게트", shop: "뺑드빱바", region: "신사동", emoji: "🥖", kind: "baguette", status: "verified" },
  { id: "b61", seed: 61, name: "생크림 앙금빵", shop: "빵나무", region: "동교동", emoji: "🥛", status: "verified" },
  { id: "b62", seed: 62, name: "휘낭시에", shop: "쿠운", region: "반포", emoji: "🧁", kind: "financier", status: "verified" },
  { id: "b63", seed: 63, name: "식빵", shop: "한나식빵", region: "응암동", emoji: "🍞", kind: "shokupan", status: "verified" },
  { id: "b64", seed: 64, name: "에그타르트", shop: "아프리쿠스 서울역점", region: "서울역", emoji: "🥧", kind: "egg-tart", status: "verified" },
];

const BY_ID = new Map(BREADS.map((b) => [b.id, b]));

export function getBread(id: string): Bread | undefined {
  return BY_ID.get(id);
}
