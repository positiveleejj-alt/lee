/**
 * 수탁사업비 정리 — 단독 실행 HTML의 시작점.
 * scripts/build-consign-html.mjs 가 이 파일과 화면·계산 코드를 HTML 한 파일로 묶는다.
 * 웹 앱의 /consign 메뉴와 같은 코드를 쓰므로 한 곳만 고치면 둘 다 바뀐다.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PageHeader } from "@/components/ui";
import { ConsignClient } from "@/app/(app)/consign/consign-client";
import { CONSIGN_DESCRIPTION, CONSIGN_TITLE } from "@/lib/consign/version";

function App() {
  return (
    <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
      <PageHeader title={CONSIGN_TITLE} description={CONSIGN_DESCRIPTION} />
      <ConsignClient />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
