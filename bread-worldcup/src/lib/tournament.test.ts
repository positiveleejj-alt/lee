import { describe, expect, test } from "vitest";
import { BREADS } from "@/data/breads";
import { mulberry32 } from "./bracket";
import {
  isFinished,
  pick,
  progress,
  startTournament,
  type TournamentState,
} from "./tournament";

const fresh = () => startTournament(BREADS, mulberry32(3));

function playUntilFinal(choose: "a" | "b"): TournamentState {
  let s = fresh();
  while (s.round > 2) {
    const m = s.matches[s.index];
    s = pick(s, s.index, m[choose]);
  }
  return s;
}

describe("tournament", () => {
  test("starts at round 64 with 32 matches", () => {
    const s = fresh();
    expect(s.round).toBe(64);
    expect(s.matches).toHaveLength(32);
    expect(s.index).toBe(0);
    expect(s.champion).toBeNull();
  });

  test("advances to the next round after all matches are picked", () => {
    let s = fresh();
    for (let i = 0; i < 32; i++) s = pick(s, s.index, s.matches[s.index].a);
    expect(s.round).toBe(32);
    expect(s.matches).toHaveLength(16);
    expect(s.index).toBe(0);
    expect(s.winners).toEqual([]);
  });

  test("plays to a champion in 63 picks", () => {
    let s = fresh();
    let picks = 0;
    while (!isFinished(s)) {
      s = pick(s, s.index, s.matches[s.index].a);
      picks++;
    }
    expect(picks).toBe(63);
    expect(s.champion).not.toBeNull();
    expect(s.runnerUp).not.toBeNull();
    expect(s.champion).not.toBe(s.runnerUp);
  });

  test("records the loser of the final as runnerUp", () => {
    const final = playUntilFinal("a");
    const { a, b } = final.matches[0];
    const done = pick(final, 0, b);
    expect(done.champion).toBe(b);
    expect(done.runnerUp).toBe(a);
  });

  test("ignores a stale or repeated pick", () => {
    const s0 = fresh();
    const s1 = pick(s0, 0, s0.matches[0].a);
    expect(s1.index).toBe(1);
    expect(pick(s1, 0, s0.matches[0].a)).toBe(s1);
    expect(pick(s1, 5, s1.matches[1].a)).toBe(s1);
  });

  test("ignores a winner who is not in the match", () => {
    const s = fresh();
    expect(pick(s, 0, "zzz")).toBe(s);
    expect(pick(s, 0, s.matches[1].a)).toBe(s);
  });

  test("ignores picks after the tournament is finished", () => {
    const final = playUntilFinal("a");
    const done = pick(final, 0, final.matches[0].a);
    expect(isFinished(done)).toBe(true);
    expect(pick(done, 0, done.matches[0].b)).toBe(done);
  });

  test("progress labels each round", () => {
    const labels: string[] = [];
    let s = fresh();
    labels.push(progress(s).label);
    expect(progress(s)).toEqual({ label: "64강", current: 1, total: 32 });
    while (!isFinished(s)) {
      const before = s.round;
      s = pick(s, s.index, s.matches[s.index].a);
      if (!isFinished(s) && s.round !== before) labels.push(progress(s).label);
    }
    expect(labels).toEqual(["64강", "32강", "16강", "8강", "4강", "결승"]);
    expect(progress(playUntilFinal("a"))).toEqual({ label: "결승", current: 1, total: 1 });
  });

  test("pick does not mutate the input state", () => {
    const s = fresh();
    const snapshot = JSON.stringify(s);
    pick(s, 0, s.matches[0].a);
    expect(JSON.stringify(s)).toBe(snapshot);
  });
});
