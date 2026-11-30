import { ImageResponse } from "next/og";
import { parseResult } from "@/lib/share";

const SIZE = { width: 1200, height: 630 };
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)";

/** 이미지에 쓰는 글자만 담은 Noto Sans KR 부분 폰트를 받아온다. 실패하면 null(글자는 기본 폰트로 대체). */
async function loadFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const cssRes = await fetch(
      `https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700&text=${encodeURIComponent(text)}`,
      { headers: { "User-Agent": UA } },
    );
    const css = await cssRes.text();
    const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
    if (!url) return null;
    const fontRes = await fetch(url);
    return fontRes.ok ? await fontRes.arrayBuffer() : null;
  } catch {
    return null;
  }
}

const frame = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  width: "100%",
  height: "100%",
  background: "linear-gradient(135deg, #fff1d6, #ffd9a0)",
  color: "#3b2a1e",
} as const;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const result = parseResult({
    w: searchParams.get("w") ?? undefined,
    r: searchParams.get("r") ?? undefined,
  });

  const texts = result
    ? ["내 인생 빵", "빵 월드컵 64강", "준우승", result.winner.name, result.winner.shop, result.runnerUp.name, result.runnerUp.shop]
    : ["빵 월드컵", "전국 빵집 64곳 중 내 인생 빵은?"];
  const font = await loadFont(texts.join(""));
  const fonts = font
    ? [{ name: "Noto Sans KR", data: font, weight: 700 as const, style: "normal" as const }]
    : undefined;

  const card = (withEmoji: boolean) =>
    result ? (
      <div style={frame}>
        <div style={{ display: "flex", fontSize: 40, color: "#b45309" }}>내 인생 빵</div>
        {withEmoji && <div style={{ display: "flex", fontSize: 180, marginTop: 8 }}>{result.winner.emoji}</div>}
        <div style={{ display: "flex", fontSize: 84, marginTop: 8 }}>{result.winner.name}</div>
        <div style={{ display: "flex", fontSize: 38, marginTop: 8 }}>{result.winner.shop}</div>
        <div style={{ display: "flex", fontSize: 30, marginTop: 36, color: "#78624e" }}>
          준우승 {withEmoji ? `${result.runnerUp.emoji} ` : ""}
          {result.runnerUp.shop} {result.runnerUp.name}
        </div>
        <div style={{ display: "flex", fontSize: 26, marginTop: 14, color: "#b45309" }}>빵 월드컵 64강</div>
      </div>
    ) : (
      <div style={frame}>
        {withEmoji && <div style={{ display: "flex", fontSize: 150 }}>🥐🥖🥯</div>}
        <div style={{ display: "flex", fontSize: 96, marginTop: 16 }}>빵 월드컵</div>
        <div style={{ display: "flex", fontSize: 38, marginTop: 16, color: "#78624e" }}>
          전국 빵집 64곳 중 내 인생 빵은?
        </div>
      </div>
    );

  // 이모지(CDN)나 글꼴을 못 받아 렌더링이 실패해도 항상 PNG를 돌려준다:
  // 1) 이모지 포함 → 2) 이모지 없이 한글 글자만 → 3) 영문 문구만.
  const full = await render(card(true), fonts);
  if (full) return full;
  if (fonts) {
    const textOnly = await render(card(false), fonts);
    if (textOnly) {
      textOnly.headers.set("cache-control", "no-store");
      return textOnly;
    }
  }
  const plain = await render(
    <div style={frame}>
      <div style={{ display: "flex", fontSize: 96 }}>BREAD WORLD CUP</div>
    </div>,
    undefined,
  );
  if (plain) {
    plain.headers.set("cache-control", "no-store");
    return plain;
  }
  return new Response(null, { status: 503, headers: { "cache-control": "no-store" } });
}

async function render(
  element: React.ReactElement,
  fonts: { name: string; data: ArrayBuffer; weight: 700; style: "normal" }[] | undefined,
): Promise<Response | null> {
  try {
    const res = new ImageResponse(element, { ...SIZE, fonts });
    // 본문은 읽을 때 만들어지므로 여기서 미리 읽어 실패를 잡는다.
    const body = await res.arrayBuffer();
    return new Response(body, { status: 200, headers: res.headers });
  } catch (e) {
    console.warn("[og] render failed:", e instanceof Error ? e.message : String(e));
    return null;
  }
}
