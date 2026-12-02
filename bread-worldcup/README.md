# 빵 월드컵

전국 빵집 64곳의 대표 빵으로 고르는 64강 이상형 월드컵. 혼자 즐기고, 결과(우승·준우승 빵)를 링크로 공유합니다. DB와 로그인은 없습니다.

## 실행

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 대진·진행·저장·공유 로직과 /api/og 테스트 (Vitest)
npm run build && npm start
BASE_URL=http://localhost:3000 node scripts/e2e-smoke.mjs   # 서버를 띄운 뒤 끝까지 돌려 보는 스모크 (playwright 필요)
```

배포 시 공유 링크 미리보기가 올바른 주소를 가리키려면 `NEXT_PUBLIC_SITE_URL`(예: `https://example.com`)을 설정하세요. Vercel에서는 `VERCEL_PROJECT_PRODUCTION_URL`이 있으면 그것을 씁니다.

## 구조

- `src/data/breads.ts` 빵 64개(시드 순). 가게·메뉴는 기사·SNS 기준이며 `status`(`verified` / `weak` 출처 하나 / `shop-only` 가게만 확인)로 확인 정도를 적어 둡니다.
- `src/lib/` 순수 로직: `bracket`(1라운드 대진, 상위 16시드끼리·같은 가게끼리 안 만나게), `tournament`(진행 상태), `storage`(localStorage), `share`(결과 링크·공유).
- `src/app/` 화면: `/` 시작, `/play` 진행, `/result?w=<id>&r=<id>` 결과, `/api/og` 공유 미리보기 이미지.
- 설계·계획: 저장소 루트 `docs/superpowers/specs/2026-11-30-bread-worldcup-design.md`, `docs/superpowers/plans/2026-11-30-bread-worldcup.md`.

## 사진

`public/breads/<id>.jpg`(예: `b11.jpg`)가 있으면 카드와 결과 화면에 사진이, 없으면 이모지가 나옵니다. id와 빵 목록은 `src/data/breads.ts`를 보세요. 사진은 가로 900px 안팎 JPEG를 권장합니다.

## 알아둘 점

- 미리보기 이미지는 한글 글꼴(Google Fonts)과 이모지(CDN)를 요청 시 내려받습니다. 못 받으면 이모지 없는 이미지, 그것도 안 되면 영문 이미지로 대체됩니다.
- 이 앱은 저장소 루트의 회계 시스템과 코드를 공유하지 않습니다. 새 저장소로 옮길 때는 `bread-worldcup/` 폴더를 통째로 복사하면 됩니다.
