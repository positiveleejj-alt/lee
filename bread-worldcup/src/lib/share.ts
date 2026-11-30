import { getBread, type Bread } from "@/data/breads";

type Param = string | string[] | undefined;

export function resultPath(winnerId: string, runnerUpId: string): string {
  return `/result?w=${encodeURIComponent(winnerId)}&r=${encodeURIComponent(runnerUpId)}`;
}

const first = (v: Param) => (Array.isArray(v) ? v[0] : v);

export function parseResult(params: {
  w?: Param;
  r?: Param;
}): { winner: Bread; runnerUp: Bread } | null {
  const w = first(params.w);
  const r = first(params.r);
  if (!w || !r || w === r) return null;
  const winner = getBread(w);
  const runnerUp = getBread(r);
  return winner && runnerUp ? { winner, runnerUp } : null;
}

export function shareText(winner: Bread): string {
  return `내 인생 빵은 ${winner.shop}의 ${winner.name}! 빵 월드컵 64강`;
}

export type ShareOutcome = "shared" | "copied" | "manual";

export async function shareResult(
  url: string,
  text: string,
  nav: {
    share?: (data: { url: string; text: string }) => Promise<void>;
    clipboard?: { writeText: (s: string) => Promise<void> };
  },
): Promise<ShareOutcome> {
  if (nav.share) {
    try {
      await nav.share({ url, text });
      return "shared";
    } catch (e) {
      // 사용자가 공유 창을 닫은 경우에는 조용히 주소만 보여준다.
      if (e instanceof Error && e.name === "AbortError") return "manual";
    }
  }
  if (nav.clipboard) {
    try {
      await nav.clipboard.writeText(url);
      return "copied";
    } catch {
      // 아래 manual로
    }
  }
  return "manual";
}
