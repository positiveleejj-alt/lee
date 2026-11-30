import { describe, expect, test } from "vitest";
import { BREADS } from "@/data/breads";
import { mulberry32 } from "./bracket";
import { STORAGE_KEY, clearState, loadState, parseState, saveState } from "./storage";
import { pick, startTournament } from "./tournament";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
    removeItem: (k: string) => {
      delete data[k];
    },
  };
}

const throwing = {
  getItem: () => {
    throw new Error("denied");
  },
  setItem: () => {
    throw new Error("denied");
  },
  removeItem: () => {
    throw new Error("denied");
  },
};

const sample = () => {
  const s = startTournament(BREADS, mulberry32(9));
  return pick(s, 0, s.matches[0].a);
};

describe("storage", () => {
  test("round-trips a saved state", () => {
    const st = fakeStorage();
    const s = sample();
    saveState(s, st);
    expect(loadState(st)).toEqual(s);
  });

  test("returns null when nothing is saved", () => {
    expect(loadState(fakeStorage())).toBeNull();
  });

  test("returns null for invalid JSON", () => {
    expect(loadState(fakeStorage({ [STORAGE_KEY]: "{bad json" }))).toBeNull();
  });

  test("returns null for a different version", () => {
    const old = { ...sample(), version: 0 };
    expect(loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify(old) }))).toBeNull();
  });

  test("returns null when a bread id is unknown", () => {
    const s = sample();
    const bad = { ...s, matches: [{ a: "zzz", b: s.matches[0].b }, ...s.matches.slice(1)] };
    expect(loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify(bad) }))).toBeNull();
  });

  test("returns null when the shape is wrong", () => {
    const s = sample();
    for (const bad of [
      { ...s, matches: "nope" },
      { ...s, index: 99 },
      { ...s, index: -1 },
      { ...s, winners: [1, 2] },
      null,
      "string",
    ]) {
      expect(loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify(bad) }))).toBeNull();
    }
  });

  test("does not throw when storage access throws", () => {
    expect(loadState(throwing)).toBeNull();
    expect(() => saveState(sample(), throwing)).not.toThrow();
    expect(() => clearState(throwing)).not.toThrow();
  });

  test("clearState removes the saved state", () => {
    const st = fakeStorage();
    saveState(sample(), st);
    clearState(st);
    expect(loadState(st)).toBeNull();
  });

  test("parseState validates a raw string the same way loadState does", () => {
    const s = sample();
    expect(parseState(JSON.stringify(s))).toEqual(s);
    expect(parseState(null)).toBeNull();
    expect(parseState("{bad json")).toBeNull();
    expect(parseState(JSON.stringify({ ...s, version: 0 }))).toBeNull();
  });
});
