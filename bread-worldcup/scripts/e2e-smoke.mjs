// 실행 중인 앱(BASE_URL, 기본 http://localhost:3000)을 브라우저로 끝까지 돌려 보는 스모크 테스트.
// 필요: playwright (없으면 `npm i -D playwright && npx playwright install chromium`)
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

const header = (page) => page.locator("header").innerText().then((t) => t.replace(/\s+/g, " ").trim());
const firstCard = (page) => page.locator("section button").first();

// 앱이 연타를 막으므로(300ms) 사람처럼 약간 간격을 둔다.
const human = (page) => page.waitForTimeout(350);

async function pickOnce(page) {
  await human(page);
  const before = await header(page);
  await firstCard(page).click();
  await page.waitForFunction(
    (prev) => !document.querySelector("header") || document.querySelector("header").innerText.replace(/\s+/g, " ").trim() !== prev,
    before,
  );
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 375, height: 760 } });
  const page = await context.newPage();

  // 1) 시작 → 63번 선택 → 결과
  await page.goto(BASE_URL + "/");
  await page.getByRole("button", { name: "시작하기" }).click();
  await page.waitForURL("**/play");
  await page.waitForSelector("header");
  assert.match(await header(page), /64강 1\/32/);

  for (let i = 1; i <= 10; i++) await pickOnce(page);

  // 2) 중간에 새로고침해도 이어진다
  await page.reload();
  await page.waitForSelector("header");
  assert.match(await header(page), /64강 11\/32/);

  for (let i = 11; i <= 62; i++) await pickOnce(page);
  assert.match(await header(page), /결승 1\/1/);
  await human(page);
  await firstCard(page).click();
  await page.waitForURL(/\/result\?w=b\d\d&r=b\d\d/);

  // 4) 결과 화면과 같은 링크를 새 브라우저 컨텍스트로 열기
  await page.waitForSelector("text=바뀌었을 수 있어요"); // 클라이언트 이동 후에도 /play가 숨겨진 채 남아 있어 보이는 h1만 읽는다
  const resultUrl = page.url();
  const winner = (await page.locator("h1:visible").innerText()).trim();
  assert.ok(winner.length > 0);
  const other = await (await browser.newContext()).newPage();
  await other.goto(resultUrl);
  await other.waitForSelector("text=바뀌었을 수 있어요");
  assert.equal((await other.locator("h1:visible").innerText()).trim(), winner);

  // 5) 끝난 뒤 "다시 하기"를 누르면(클라이언트 이동) 새 토너먼트가 시작된다
  //    (완주 직후 같은 탭에서 이어지는 클라이언트 이동이어야 재현된다. goto로 다시 열면 안 된다)
  await page.getByRole("button", { name: "다시 하기" }).click();
  await page.waitForURL("**/play");
  await page.waitForSelector("header");
  assert.match(await header(page), /64강 1\/32/);

  await human(page);
  // 6) 더블클릭해도 한 번만 진행된다
  await firstCard(page).dblclick();
  await page.waitForTimeout(600);
  assert.match(await header(page), /64강 2\/32/);

  // 7) 진행 중(2/32)에 뒤로 가면 시작 화면이 "이어하기"를 보여 주고, "새로 시작"은 처음부터 시작한다
  await page.goBack(); // /result (숨겨져 있던 화면)
  await page.goBack(); // /
  await page.waitForSelector("text=이어하기 (64강 2/32)");
  await page.getByRole("button", { name: "새로 시작" }).click();
  await page.waitForURL("**/play");
  await page.waitForSelector("header");
  assert.match(await header(page), /64강 1\/32/);

  // 3) 저장값이 깨져 있어도 새 토너먼트가 시작된다
  await page.goto(BASE_URL + "/");
  await page.evaluate(() => localStorage.setItem("bread-worldcup:v1", "{bad json"));
  await page.goto(BASE_URL + "/play");
  await page.waitForSelector("header");
  assert.match(await header(page), /64강 1\/32/);

  console.log("e2e smoke: OK (winner: " + winner + ")");
} finally {
  await browser.close();
}
