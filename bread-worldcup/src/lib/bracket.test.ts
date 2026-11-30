import { describe, expect, test } from "vitest";
import { BREADS, getBread, type Bread } from "@/data/breads";
import { createFirstRound, mulberry32, pairNextRound } from "./bracket";

const synthetic = (shopOf: (seed: number) => string): Bread[] =>
  Array.from({ length: 64 }, (_, i) => ({
    id: "b" + String(i + 1).padStart(2, "0"),
    seed: i + 1,
    name: `빵${i + 1}`,
    shop: shopOf(i + 1),
    region: "서울",
    emoji: "🍞",
    status: "verified" as const,
  }));

const ids = (matches: { a: string; b: string }[]) =>
  matches.flatMap((m) => [m.a, m.b]);

describe("createFirstRound", () => {
  test("covers every bread exactly once", () => {
    const matches = createFirstRound(BREADS, mulberry32(1));
    expect(matches).toHaveLength(32);
    expect(ids(matches).sort()).toEqual(BREADS.map((b) => b.id).sort());
  });

  test("never pairs two top-16 seeds in round 1", () => {
    for (let s = 1; s <= 200; s++) {
      for (const m of createFirstRound(BREADS, mulberry32(s))) {
        const topCount = [m.a, m.b].filter((id) => getBread(id)!.seed <= 16).length;
        expect(topCount).toBeLessThanOrEqual(1);
      }
    }
  });

  test("never pairs breads from the same shop", () => {
    const breads = synthetic((seed) => (seed === 20 || seed === 21 ? "X" : `shop${seed}`));
    const byId = new Map(breads.map((b) => [b.id, b]));
    for (let s = 1; s <= 200; s++) {
      for (const m of createFirstRound(breads, mulberry32(s))) {
        expect(byId.get(m.a)!.shop).not.toBe(byId.get(m.b)!.shop);
      }
    }
  });

  test("never pairs two breads of the same kind in round 1 (real data)", () => {
    for (let s = 1; s <= 200; s++) {
      for (const m of createFirstRound(BREADS, mulberry32(s))) {
        const ka = getBread(m.a)!.kind;
        const kb = getBread(m.b)!.kind;
        if (ka && kb) expect(ka).not.toBe(kb);
      }
    }
  });

  test("terminates when constraints cannot be met", () => {
    const breads = synthetic(() => "same");
    const matches = createFirstRound(breads, mulberry32(7));
    expect(matches).toHaveLength(32);
    expect(ids(matches).sort()).toEqual(breads.map((b) => b.id).sort());
  });

  test("is deterministic for a given rng seed and varies across seeds", () => {
    const a1 = createFirstRound(BREADS, mulberry32(5));
    const a2 = createFirstRound(BREADS, mulberry32(5));
    const b = createFirstRound(BREADS, mulberry32(6));
    expect(a1).toEqual(a2);
    expect(a1).not.toEqual(b);
  });
});

describe("pairNextRound", () => {
  test("pairs adjacent winners", () => {
    expect(pairNextRound(["a", "b", "c", "d"])).toEqual([
      { a: "a", b: "b" },
      { a: "c", b: "d" },
    ]);
  });
});
