import { describe, expect, test } from "vitest";
import { BREADS, getBread } from "./breads";

describe("BREADS", () => {
  test("has 64 breads with unique ids b01..b64 matching seed", () => {
    expect(BREADS).toHaveLength(64);
    const seeds = BREADS.map((b) => b.seed).sort((x, y) => x - y);
    expect(seeds).toEqual(Array.from({ length: 64 }, (_, i) => i + 1));
    for (const b of BREADS) {
      expect(b.id).toBe("b" + String(b.seed).padStart(2, "0"));
    }
    expect(new Set(BREADS.map((b) => b.id)).size).toBe(64);
  });

  test("uses 성심당 exactly once, with 잠봉뵈르", () => {
    const sungsimdang = BREADS.filter((b) => b.shop === "성심당");
    expect(sungsimdang).toHaveLength(1);
    expect(sungsimdang[0].name).toBe("잠봉뵈르");
  });

  test("excludes ETF and 소보로", () => {
    for (const b of BREADS) {
      expect(b.shop).not.toContain("ETF");
      expect(b.name).not.toContain("소보로");
    }
  });

  test("limits 소금빵 breads to 7", () => {
    expect(BREADS.filter((b) => b.name.includes("소금빵"))).toHaveLength(7);
  });

  test("has non-empty name, shop, region, emoji", () => {
    for (const b of BREADS) {
      for (const field of [b.name, b.shop, b.region, b.emoji]) {
        expect(field.trim().length).toBeGreaterThan(0);
      }
    }
  });

  test("getBread resolves known ids and returns undefined for unknown", () => {
    expect(getBread("b11")?.name).toBe("잠봉뵈르");
    expect(getBread("b99")).toBeUndefined();
  });

  test("tags breads of the same kind so round 1 can keep them apart", () => {
    const count = (kind: string) => BREADS.filter((b) => b.kind === kind).length;
    expect(count("salt-bread")).toBe(7);
    expect(count("egg-tart")).toBe(3);
    expect(count("financier")).toBe(3);
    expect(count("madeleine")).toBe(2);
    expect(count("mammoth")).toBe(3);
    expect(count("baguette")).toBe(4);
    expect(count("bagel")).toBeGreaterThanOrEqual(6);
    expect(count("shokupan")).toBeGreaterThanOrEqual(3);
  });
});
