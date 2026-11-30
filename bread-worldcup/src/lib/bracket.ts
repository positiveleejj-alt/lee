import type { Bread } from "@/data/breads";

export type Match = { a: string; b: string };
export type Rng = () => number;

const TOP_SEED_LIMIT = 16;
const MAX_ATTEMPTS = 200;

export function mulberry32(seed: number): Rng {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function isValid(pairs: [Bread, Bread][]): boolean {
  return pairs.every(
    ([x, y]) =>
      x.shop !== y.shop &&
      !(x.kind && x.kind === y.kind) &&
      !(x.seed <= TOP_SEED_LIMIT && y.seed <= TOP_SEED_LIMIT),
  );
}

function buildOnce(breads: readonly Bread[], rng: Rng): [Bread, Bread][] {
  const top = shuffle(breads.filter((b) => b.seed <= TOP_SEED_LIMIT), rng);
  const rest = shuffle(breads.filter((b) => b.seed > TOP_SEED_LIMIT), rng);
  const pool: Bread[] = [];
  // 상위 시드를 나머지와 하나씩 짝지은 뒤(top[i], rest[i]), 남은 빵끼리 짝지음
  const pairs: [Bread, Bread][] = [];
  const paired = Math.min(top.length, rest.length);
  for (let i = 0; i < paired; i++) pairs.push([top[i], rest[i]]);
  pool.push(...top.slice(paired), ...rest.slice(paired));
  for (let i = 0; i + 1 < pool.length; i += 2) pairs.push([pool[i], pool[i + 1]]);
  return shuffle(pairs, rng);
}

/** 64개(짝수 개)를 받아 1라운드 매치를 만든다. 제약을 못 맞추면 마지막 시도를 그대로 돌려준다. */
export function createFirstRound(breads: readonly Bread[], rng: Rng): Match[] {
  let pairs = buildOnce(breads, rng);
  for (let attempt = 1; attempt < MAX_ATTEMPTS && !isValid(pairs); attempt++) {
    pairs = buildOnce(breads, rng);
  }
  return pairs.map(([x, y]) =>
    rng() < 0.5 ? { a: x.id, b: y.id } : { a: y.id, b: x.id },
  );
}

export function pairNextRound(winners: readonly string[]): Match[] {
  const matches: Match[] = [];
  for (let i = 0; i + 1 < winners.length; i += 2) {
    matches.push({ a: winners[i], b: winners[i + 1] });
  }
  return matches;
}
