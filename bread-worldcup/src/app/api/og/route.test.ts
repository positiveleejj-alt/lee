import { afterEach, describe, expect, test, vi } from "vitest";
import { GET } from "./route";

afterEach(() => vi.unstubAllGlobals());

async function png(url: string) {
  const res = await GET(new Request(url));
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { res, bytes };
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

describe("GET /api/og", () => {
  test("returns a png for a valid result even when the font download fails", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const { res, bytes } = await png("http://x.test/api/og?w=b11&r=b03");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
    expect(Array.from(bytes.slice(0, 4))).toEqual(PNG_MAGIC);
  });

  test("returns the default png (200) for missing, unknown or identical ids", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    for (const q of ["", "?w=zzz&r=b03", "?w=b11&r=b11", "?w=b11"]) {
      const { res, bytes } = await png("http://x.test/api/og" + q);
      expect(res.status).toBe(200);
      expect(Array.from(bytes.slice(0, 4))).toEqual(PNG_MAGIC);
    }
  });
});
