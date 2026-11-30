# 빵 월드컵 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 전국 트렌디 베이커리 64곳의 빵으로 혼자 하는 64강 이상형 월드컵 웹앱을 만들고, 우승 빵을 링크/미리보기 이미지로 공유할 수 있게 한다.

**Architecture:** `bread-worldcup/` 폴더의 독립 Next.js(App Router) 앱. 대진·진행 로직은 UI와 분리된 순수 함수(`src/lib`)로 만들어 Vitest로 검증하고, 진행 상태는 localStorage에 저장한다. 결과는 `/result?w=<id>&r=<id>` URL에 담고, 미리보기 이미지는 `/api/og` 라우트가 `ImageResponse`로 만든다. DB·로그인 없음.

**Tech Stack:** Next.js(App Router) + TypeScript + Tailwind, Vitest, Vercel 배포. UI 확인용으로 Playwright(이 세션 환경에는 설치되어 있음).

**Spec:** `docs/superpowers/specs/2026-11-30-bread-worldcup-design.md` (빵 64개 표와 시드는 이 문서의 "빵 목록" 표가 기준이다. 실행자는 spec과 이 계획을 모두 읽는다.)

## Global Constraints

- 앱은 `bread-worldcup/`에 둔다. 저장소 루트의 회계 시스템(`src/`, `supabase/`)과 코드·DB·인증을 공유하지 않는다.
- 이 저장소 `AGENTS.md`: 이 Next.js는 기존 지식과 다르다. 코드를 쓰기 전에 `bread-worldcup/node_modules/next/dist/docs/`의 해당 가이드(라우팅, 메타데이터, `ImageResponse`, 클라이언트 컴포넌트)를 읽고 폐기 안내를 따른다.
- 빵은 64개. 한 가게 한 메뉴 구성이며, 성심당은 11번 잠봉뵈르 하나뿐. ETF베이커리와 소보로 계열은 넣지 않는다. 소금빵 계열은 7개(베통, 자연도, 아티스트, 소하염전, 솔트24, 안스, 콜드버터).
- 사진을 쓰지 않는다. 이모지 + 색 카드로 표현한다.
- URL에는 한글 이름이 아닌 빵 id(`b01`~`b64`, 시드 번호의 2자리 표기)를 쓴다.
- 결과 화면 하단에 "가게·메뉴 정보는 기사·SNS 기준이며 바뀌었을 수 있어요." 취지의 안내를 둔다.
- 모바일 한 손 조작: 두 카드는 모바일에서 위아래, 데스크톱에서 좌우. 카드 터치 영역은 충분히 크게.
- 로그인, DB, 전체 통계, 가게 위치/영업 정보는 만들지 않는다.
- 커밋은 태스크마다. 커밋 메시지 끝에 다음 두 줄을 붙인다:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` / `Claude-Session: https://claude.ai/code/session_01ApMoHHSvAVNFe1cLzbgViG`
- 개발 브랜치는 `claude/quirky-goldberg-umtr2g`. 다른 브랜치로 푸시하지 않는다.

## Review Focus

명세가 침묵하지만 쓰는 사람이 부딪힐 입력, 가능성이 높은 순서:

1. localStorage에 깨진 JSON, 옛 버전, 존재하지 않는 빵 id가 들어 있어도 앱이 죽지 않고 새 토너먼트로 시작한다. → Task 5
2. 카드를 빠르게 두 번 누르거나 이미 지나간 매치에 선택이 들어와도 한 번만 진행된다. → Task 4
3. `/result`에 id가 없거나, 모르는 id이거나, 우승과 준우승이 같으면 에러 대신 안내와 "다시 하기" 링크가 나오고 OG 이미지는 기본 이미지로 나온다. → Task 5, 7
4. 시드 제약(상위 16시드끼리 1라운드에서 안 만남, 같은 가게끼리 안 만남)이 어떤 난수에서도 지켜지고, 제약을 못 맞추는 입력에서도 무한 루프 없이 끝난다. → Task 3
5. Web Share API와 클립보드가 둘 다 없거나 거부되어도 링크를 직접 복사할 수 있게 주소를 보여준다. → Task 5, 7

---

### Task 1: 앱 뼈대와 테스트 도구

**Files:**
- Create: `bread-worldcup/` (create-next-app 결과), `bread-worldcup/vitest.config.ts`
- Modify: `tsconfig.json` (루트, `exclude`에 `"bread-worldcup"` 추가), `eslint.config.mjs` (루트, `globalIgnores`에 `"bread-worldcup/**"` 추가)

**Interfaces:**
- Produces: `npm test`(= `vitest run`), `npm run build`, `npm run lint`가 `bread-worldcup/`에서 동작. 경로 별칭 `@/*` → `bread-worldcup/src/*`.

- [ ] **Step 1: `bread-worldcup/`에 App Router + TypeScript + Tailwind + ESLint + `src/` 디렉터리 + `@/*` 별칭으로 앱을 만든다 (`npx create-next-app@latest bread-worldcup`, 프롬프트는 이 옵션들에 맞춘다).** 생성된 `.gitignore`가 `bread-worldcup/node_modules`와 `.next`를 무시하는지 확인한다(루트 `.gitignore`는 `/node_modules`로 고정되어 있다).
- [ ] **Step 2: `bread-worldcup/node_modules/next/dist/docs/`에서 라우팅, 메타데이터(`generateMetadata`), `ImageResponse`, 클라이언트 컴포넌트 관련 문서를 읽고, 이 버전에서 이후 태스크가 쓸 API 이름을 메모한다(코드에는 아직 쓰지 않는다).**
- [ ] **Step 3: 루트 `tsconfig.json`과 `eslint.config.mjs`가 새 앱을 건드리지 않게 제외하고, 루트에서 `npx tsc --noEmit`(또는 기존 빌드)가 새 앱 때문에 깨지지 않는지 확인한다.**
- [ ] **Step 4: `vitest`를 `bread-worldcup`의 devDependency로 추가하고 `vitest.config.ts`에 `@` 별칭, `environment: "node"`를 설정한다. `package.json`에 `"test": "vitest run"`을 추가한다.**
- [ ] **Step 5: `src/lib/smoke.test.ts`에 `expect(1 + 1).toBe(2)` 테스트를 쓰고 `npm test`가 통과하는지 확인한 뒤 파일을 지운다. `npm run build`와 `npm run lint`도 통과해야 한다.**
- [ ] **Step 6: Commit** — `git add bread-worldcup tsconfig.json eslint.config.mjs` / `feat: bread-worldcup 앱 뼈대 추가`

---

### Task 2: 빵 데이터

**Files:**
- Create: `bread-worldcup/src/data/breads.ts`, `bread-worldcup/src/data/breads.test.ts`

**Interfaces:**
- Produces:
  - `type BreadStatus = "verified" | "weak" | "shop-only"` (spec 표의 ✓ → verified, ⚠ → weak, △ → shop-only)
  - `interface Bread { id: string; seed: number; name: string; shop: string; region: string; emoji: string; status: BreadStatus }`
  - `const BREADS: readonly Bread[]` (64개, 시드 순)
  - `function getBread(id: string): Bread | undefined`

- [ ] **Step 1: `breads.test.ts`를 쓴다. 테스트 이름과 단언:**
  - `has 64 breads with unique ids b01..b64 matching seed` — 길이 64, `id === "b" + String(seed).padStart(2, "0")`, 시드는 1~64가 하나씩.
  - `uses 성심당 exactly once, with 잠봉뵈르` — `shop === "성심당"`인 항목은 1개이고 `name === "잠봉뵈르"`.
  - `excludes ETF and 소보로` — 어떤 `shop`에도 "ETF"가 없고, 어떤 `name`에도 "소보로"가 없다.
  - `limits 소금빵 breads to 7` — `name`에 "소금빵"이 들어가는 항목이 7개.
  - `has non-empty name, shop, region, emoji` — 모든 필드가 비어 있지 않다.
  - `getBread resolves known ids and returns undefined for unknown` — `getBread("b11")?.name === "잠봉뵈르"`, `getBread("b99") === undefined`.
- [ ] **Step 2: `npm test`로 실패 확인.**
- [ ] **Step 3: `breads.ts`에 spec의 "빵 목록 (64개)" 표를 그대로 옮긴다(가게, 빵 이름, 지역, 상태; `(…)` 같은 비고와 "교체" 표기는 제외). 이모지는 빵 종류에 맞게 구현자가 고른다(베이글 🥯, 크루아상 🥐, 식빵 🍞, 에그타르트·파이 🥧 등, 마땅한 게 없으면 🥖/🍰).**
- [ ] **Step 4: `npm test` 통과 확인.**
- [ ] **Step 5: Commit** — `feat: 빵 64개 데이터 추가`

---

### Task 3: 1라운드 대진 생성

**Files:**
- Create: `bread-worldcup/src/lib/bracket.ts`, `bread-worldcup/src/lib/bracket.test.ts`

**Interfaces:**
- Consumes: `Bread`, `BREADS` (Task 2)
- Produces:
  - `type Match = { a: string; b: string }` (빵 id)
  - `type Rng = () => number` (0 이상 1 미만)
  - `function mulberry32(seed: number): Rng`
  - `function createFirstRound(breads: readonly Bread[], rng: Rng): Match[]` — 64개면 32개 매치
  - `function pairNextRound(winners: readonly string[]): Match[]` — 인접한 둘씩 짝지음

- [ ] **Step 1: `bracket.test.ts`를 쓴다.**
  - `covers every bread exactly once` — `BREADS`와 `mulberry32(1)`로 만든 32개 매치에 64개 id가 중복 없이 모두 있다.
  - `never pairs two top-16 seeds in round 1` — 난수 시드 1~200 각각에서, 각 매치에 시드 16 이하는 많아야 하나.
  - `never pairs breads from the same shop` — 같은 가게 빵 둘을 가진 합성 데이터(가게 "X" 2개 + 나머지 62개는 서로 다른 가게)로, 난수 시드 1~200에서 어떤 매치도 같은 가게끼리가 아니다.
  - `terminates when constraints cannot be met` — 모든 빵이 같은 가게인 합성 64개로도 호출이 끝나고 32개 매치를 돌려준다(제약은 포기하고 대진은 완성).
  - `is deterministic for a given rng seed and varies across seeds` — 같은 시드는 같은 결과, 서로 다른 시드 둘은 다른 결과.
  - `pairNextRound pairs adjacent winners` — `["a","b","c","d"]` → `[{a:"a",b:"b"},{a:"c",b:"d"}]`.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: `bracket.ts` 구현. 접근: 상위 16시드와 나머지 48개를 각각 셔플 → 상위 16개를 나머지와 하나씩 짝지음 → 남은 32개끼리 짝지음 → 매치 순서를 셔플. 같은 가게 매치가 생기면 상대를 다른 매치와 교환하는 방식으로 최대 N회(상수) 재시도하고, 그래도 안 되면 제약을 포기한 결과를 반환한다.**
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: Commit** — `feat: 시드 제약을 지키는 1라운드 대진 생성`

---

### Task 4: 토너먼트 진행 로직

**Files:**
- Create: `bread-worldcup/src/lib/tournament.ts`, `bread-worldcup/src/lib/tournament.test.ts`

**Interfaces:**
- Consumes: `Match`, `Rng`, `createFirstRound`, `pairNextRound` (Task 3), `Bread` (Task 2)
- Produces:
  - `interface TournamentState { version: 1; round: number; matches: Match[]; index: number; winners: string[]; champion: string | null; runnerUp: string | null }` (`round`는 64, 32, 16, 8, 4, 2)
  - `function startTournament(breads: readonly Bread[], rng: Rng): TournamentState`
  - `function pick(state: TournamentState, matchIndex: number, winnerId: string): TournamentState`
  - `function isFinished(state: TournamentState): boolean`
  - `function progress(state: TournamentState): { label: string; current: number; total: number }` — label은 `"64강"`, `"32강"`, `"16강"`, `"8강"`, `"4강"`, `"결승"`; current는 `index + 1`; total은 해당 라운드 매치 수

- [ ] **Step 1: `tournament.test.ts`를 쓴다.**
  - `starts at round 64 with 32 matches` — `round === 64`, `matches.length === 32`, `index === 0`, `champion === null`.
  - `advances to the next round after all matches are picked` — 32번 `pick`(항상 `a`) 뒤 `round === 32`, `matches.length === 16`, `index === 0`, `winners`는 비어 있다.
  - `plays to a champion in 63 picks` — 항상 `a`를 고르면 63번째 `pick` 뒤 `isFinished`가 true이고 `champion`, `runnerUp`이 서로 다른 id.
  - `records the loser of the final as runnerUp` — 결승에서 `b`를 고르면 `champion`은 `b`, `runnerUp`은 `a`.
  - `ignores a stale or repeated pick` — `pick(state, 0, a)` 이후 같은 `pick(state2, 0, a)`는 `state2`와 같은 객체를 돌려준다(진행 없음). `matchIndex`가 `state.index`와 다를 때도 같다.
  - `ignores a winner who is not in the match` — 모르는 id는 상태를 바꾸지 않는다.
  - `ignores picks after the tournament is finished`.
  - `progress labels each round` — 라운드별 label이 위 목록과 같고, 결승은 `"결승"`, `current/total`이 `1/1`.
  - `pick does not mutate the input state`.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: `tournament.ts` 구현. `pick`은 순수 함수이며 새 객체를 반환한다. 라운드의 마지막 매치가 끝나면 `pairNextRound(winners)`로 다음 라운드를 만들고, 결승이 끝나면 `champion`/`runnerUp`을 채운다.**
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: Commit** — `feat: 토너먼트 진행 로직 추가`

---

### Task 5: 저장, 결과 링크, 공유 유틸

**Files:**
- Create: `bread-worldcup/src/lib/storage.ts`, `bread-worldcup/src/lib/storage.test.ts`, `bread-worldcup/src/lib/share.ts`, `bread-worldcup/src/lib/share.test.ts`

**Interfaces:**
- Consumes: `TournamentState` (Task 4), `BREADS`, `getBread`, `Bread` (Task 2)
- Produces:
  - `const STORAGE_KEY = "bread-worldcup:v1"`
  - `function loadState(storage?: Pick<Storage, "getItem">): TournamentState | null`
  - `function saveState(state: TournamentState, storage?: Pick<Storage, "setItem">): void`
  - `function clearState(storage?: Pick<Storage, "removeItem">): void`
  - `function resultPath(winnerId: string, runnerUpId: string): string` — 예: `"/result?w=b11&r=b03"`
  - `function parseResult(params: { w?: string | string[]; r?: string | string[] }): { winner: Bread; runnerUp: Bread } | null`
  - `function shareText(winner: Bread): string`
  - `type ShareOutcome = "shared" | "copied" | "manual"`
  - `function shareResult(url: string, text: string, nav: { share?: (d: { url: string; text: string }) => Promise<void>; clipboard?: { writeText: (s: string) => Promise<void> } }): Promise<ShareOutcome>`

- [ ] **Step 1: `storage.test.ts`를 쓴다(가짜 storage 객체 주입, 접근하면 던지는 storage 포함).**
  - `round-trips a saved state`.
  - `returns null when nothing is saved`.
  - `returns null for invalid JSON`.
  - `returns null for a different version`.
  - `returns null when a bread id is unknown` — 매치 안의 id가 `getBread`로 안 풀리면 null.
  - `returns null when the shape is wrong` — `matches`가 배열이 아니거나 `index`가 범위를 벗어나는 경우.
  - `does not throw when storage access throws` — `loadState`/`saveState`/`clearState` 모두 예외를 삼킨다(`loadState`는 null).
- [ ] **Step 2: `share.test.ts`를 쓴다.**
  - `resultPath builds /result?w=..&r=..`.
  - `parseResult returns both breads for valid ids`.
  - `parseResult returns null when w or r is missing`.
  - `parseResult returns null for unknown ids`.
  - `parseResult returns null when winner equals runnerUp`.
  - `parseResult takes the first value when a param is repeated`.
  - `shareText mentions the shop and bread name`.
  - `shareResult uses navigator.share when available` → `"shared"`.
  - `shareResult falls back to clipboard when share is missing or rejects` → `"copied"`.
  - `shareResult returns "manual" when neither works`.
- [ ] **Step 3: 실패 확인.**
- [ ] **Step 4: 구현. `loadState`는 `STORAGE_KEY`로 읽어 파싱 후 형태 검증(`isValidState`는 이 파일 안의 비공개 함수)까지 통과해야만 반환한다. `shareResult`는 `share` 사용자 취소(AbortError)도 "복사 시도"로 넘어가지 않고 `"shared"`가 아닌 결과로 처리하되, 어떤 경우에도 예외를 던지지 않는다.**
- [ ] **Step 5: 통과 확인.**
- [ ] **Step 6: Commit** — `feat: 저장, 결과 링크, 공유 유틸 추가`

---

### Task 6: 시작·플레이 화면

**Files:**
- Create: `bread-worldcup/src/components/bread-card.tsx`, `bread-worldcup/src/app/play/page.tsx`, `bread-worldcup/src/app/play/play-client.tsx`
- Modify: `bread-worldcup/src/app/page.tsx`, `bread-worldcup/src/app/layout.tsx`(제목·언어 `ko`), `bread-worldcup/src/app/globals.css`

**Interfaces:**
- Consumes: `BREADS`, `Bread` (Task 2), `startTournament`, `pick`, `progress`, `isFinished`, `TournamentState` (Task 4), `loadState`, `saveState`, `clearState` (Task 5), `resultPath` (Task 5), `mulberry32`/`Rng` (Task 3)
- Produces: 라우트 `/`(시작), `/play`(진행). `BreadCard({ bread, onPick, disabled }: { bread: Bread; onPick: () => void; disabled?: boolean })`.

- [ ] **Step 1: 시작 화면(`/`)** — 제목, "64강 빵 이상형 월드컵" 설명, "시작하기" 버튼(→ `/play`). 저장된 진행이 있으면 "이어하기"와 "새로 시작"을 같이 보여준다(`loadState` 사용, 클라이언트에서만 읽는다).
- [ ] **Step 2: `bread-card.tsx`** — 이모지, 빵 이름, 가게 이름, 지역을 보여주는 큰 버튼. 이름이 긴 빵("쌀베이글 잠봉뵈르 샌드위치")도 카드 안에서 줄바꿈된다. 접근성 이름은 "가게 빵이름".
- [ ] **Step 3: `play-client.tsx`(클라이언트 컴포넌트)** — 마운트 시 `loadState()`로 이어하기, 없으면 `startTournament(BREADS, Math.random)`로 시작하고 `saveState`. 상단에 `progress` 결과로 "64강 12/32" 표시와 진행 막대. 두 카드를 모바일은 세로, `md` 이상은 가로로 배치. 카드를 누르면 `pick(state, state.index, id)` 후 `saveState`. 키보드 ←/→로도 선택. 한 번의 선택 직후에는 같은 매치로 다시 선택이 들어와도 `pick`이 무시한다(Task 4). `isFinished`가 되면 `router.replace(resultPath(champion, runnerUp))`. 이미 끝난 저장 상태로 `/play`에 들어와도 같은 곳으로 보낸다.
- [ ] **Step 4: `/play/page.tsx`는 `play-client`를 렌더링만 한다.** 서버 렌더링 시 localStorage를 읽지 않는다(첫 렌더는 로딩 상태).
- [ ] **Step 5: 확인** — `npm run build`와 `npm run lint` 통과. `npm run dev`로 실행해 모바일 폭(375px)과 데스크톱 폭에서 `/`와 `/play`가 깨지지 않는지 Playwright 스크린샷으로 확인한다(결과 화면은 다음 태스크).
- [ ] **Step 6: Commit** — `feat: 시작·플레이 화면 추가`

---

### Task 7: 결과 화면, 공유, 미리보기 이미지

**Files:**
- Create: `bread-worldcup/src/app/result/page.tsx`, `bread-worldcup/src/app/result/share-buttons.tsx`, `bread-worldcup/src/app/api/og/route.tsx`

**Interfaces:**
- Consumes: `parseResult`, `resultPath`, `shareText`, `shareResult`, `clearState` (Task 5), `Bread` (Task 2)
- Produces: 라우트 `/result?w&r`, `GET /api/og?w&r` (1200×630 PNG). `ShareButtons({ url, text }: { url: string; text: string })`.

- [ ] **Step 1: `/api/og`** — `ImageResponse`로 1200×630 이미지를 만든다. 유효한 `w`, `r`이면 우승 빵(이모지, 이름, 가게)을 크게, 준우승을 작게. 유효하지 않으면 200으로 기본 이미지("빵 월드컵")를 돌려준다(에러 응답 금지). Task 1 Step 2에서 메모한 이 버전의 `ImageResponse` import 경로를 쓴다. 한글이 깨지지 않는지 확인하고, 필요하면 폰트를 불러오는 방식을 택한다.
- [ ] **Step 2: `/result/page.tsx`(서버 컴포넌트)** — `parseResult(await searchParams)`가 null이면 "결과 링크가 올바르지 않아요"와 "다시 하기" 링크(`/`)만 보여준다. 유효하면 우승 빵을 크게, 준우승을 작게, 공유 영역, "다시 하기" 버튼(클라이언트에서 `clearState` 후 `/play`로), 하단에 Global Constraints의 안내 문구. `generateMetadata`는 유효할 때 제목 `"내 인생 빵은 …"`과 `openGraph.images`(및 `twitter` 카드)에 `/api/og?w=..&r=..`를 넣고, 무효할 때는 기본 제목과 `/api/og`를 넣는다.
- [ ] **Step 3: `share-buttons.tsx`(클라이언트)** — "공유하기" 버튼은 `shareResult(url, text, navigator)`를 호출하고, 결과가 `"copied"`면 "링크를 복사했어요", `"manual"`이면 선택 가능한 입력 칸에 주소를 보여준다. `url`은 `window.location.origin`과 `resultPath`로 만든다.
- [ ] **Step 4: 확인** — `npm run build`, `npm run lint` 통과. `next start` 후 다음을 `curl`/Playwright로 확인:
  - `/api/og?w=b11&r=b03` → `200`, `content-type: image/png`.
  - `/api/og`, `/api/og?w=zzz&r=b03` → `200`, `image/png`.
  - `/result?w=b11&r=b03` 응답 HTML에 `og:image`가 있고 `/api/og?w=b11&r=b03`를 가리킨다.
  - `/result`, `/result?w=b11&r=b11`, `/result?w=zzz&r=b03` → 안내 문구와 다시 하기 링크, 크래시 없음.
- [ ] **Step 5: Commit** — `feat: 결과 화면, 공유, 미리보기 이미지 추가`

---

### Task 8: 끝까지 한 번 돌려보는 스모크 테스트와 마무리

**Files:**
- Create: `bread-worldcup/scripts/e2e-smoke.mjs`, `bread-worldcup/README.md`

**Interfaces:**
- Consumes: 실행 중인 앱의 `/`, `/play`, `/result`, `/api/og`

- [ ] **Step 1: `e2e-smoke.mjs`** — `playwright`의 chromium으로 `BASE_URL`(기본 `http://localhost:3000`)을 연다. 1) `/`에서 시작 → `/play`에서 첫 카드를 63번 누른다(각 클릭 뒤 진행 표시가 바뀌는지 확인) → 마지막에 URL이 `/result?w=…&r=…`가 된다. 2) 매치 중간(예: 10번 선택 뒤)에 새로고침해도 같은 진행 표시("64강 11/32")가 유지된다. 3) localStorage의 저장값을 `"{bad json"`으로 바꾸고 `/play`를 열어도 오류 없이 새 토너먼트("64강 1/32")가 시작된다. 4) 결과 화면에서 우승 빵 이름과 안내 문구가 보이고, 같은 URL을 새 컨텍스트로 열어도 같은 우승 빵이 보인다. 단언이 실패하면 비정상 종료 코드로 끝난다. (사용자 환경에 `playwright`가 없으면 `npm i -D playwright` 후 `npx playwright install chromium`; 이 세션 환경은 이미 설치되어 있어 따로 설치하지 않는다.)
- [ ] **Step 2: 실행** — `npm run build && npm start`를 띄운 뒤 `node scripts/e2e-smoke.mjs`가 0으로 끝나는지 확인. 모바일 폭(375px) 스크린샷도 한 장 찍어 카드 두 장이 한 화면에 들어오는지 본다.
- [ ] **Step 3: `README.md`** — 실행 방법(`npm run dev`/`build`/`test`), 폴더 구조 한 단락, 목록 출처·한계(기사·SNS 기준, △/⚠ 의미), 나중에 새 저장소로 옮기는 방법(폴더 통째로 복사)만 쓴다.
- [ ] **Step 4: 전체 확인** — `npm test`, `npm run lint`, `npm run build`가 모두 통과하고, 저장소 루트의 기존 앱 빌드(`npm run build` 루트)가 영향받지 않았는지(루트에 `.env`가 없어 Supabase 설정 안내 페이지가 뜨는 것은 기존 동작) 확인.
- [ ] **Step 5: Commit** — `feat: 스모크 테스트와 README 추가` 후 `git push -u origin claude/quirky-goldberg-umtr2g`
