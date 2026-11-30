import { getBread } from "@/data/breads";
import type { TournamentState } from "./tournament";

export const STORAGE_KEY = "bread-worldcup:v1";

const ROUNDS = new Set([64, 32, 16, 8, 4, 2]);

const isKnownId = (v: unknown): v is string => typeof v === "string" && !!getBread(v);
const isIdOrNull = (v: unknown) => v === null || isKnownId(v);

function isValidState(x: unknown): x is TournamentState {
  if (typeof x !== "object" || x === null) return false;
  const s = x as Record<string, unknown>;
  if (s.version !== 1) return false;
  if (typeof s.round !== "number" || !ROUNDS.has(s.round)) return false;
  if (!Array.isArray(s.matches) || s.matches.length !== s.round / 2) return false;
  const matchesOk = s.matches.every(
    (m) => typeof m === "object" && m !== null && isKnownId((m as { a?: unknown }).a) && isKnownId((m as { b?: unknown }).b),
  );
  if (!matchesOk) return false;
  if (!Number.isInteger(s.index) || (s.index as number) < 0 || (s.index as number) >= s.matches.length) {
    return false;
  }
  if (!Array.isArray(s.winners) || !s.winners.every(isKnownId)) return false;
  return isIdOrNull(s.champion) && isIdOrNull(s.runnerUp);
}

function defaultStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

const CHANGE_EVENT = "bread-worldcup:change";

function notifyChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** 같은 탭(저장·삭제)과 다른 탭(storage 이벤트)의 변경을 알려 준다. useSyncExternalStore용. */
export function subscribeState(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function readRawState(
  storage: Pick<Storage, "getItem"> | undefined = defaultStorage(),
): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

export function parseState(raw: string | null): TournamentState | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isValidState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function loadState(
  storage: Pick<Storage, "getItem"> | undefined = defaultStorage(),
): TournamentState | null {
  return parseState(readRawState(storage));
}

export function saveState(
  state: TournamentState,
  storage: Pick<Storage, "setItem"> | undefined = defaultStorage(),
): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(state));
    notifyChange();
  } catch {
    // 저장소를 못 쓰는 환경(사생활 보호 모드 등)에서는 저장 없이 계속 진행한다.
  }
}

export function clearState(
  storage: Pick<Storage, "removeItem"> | undefined = defaultStorage(),
): void {
  try {
    storage?.removeItem(STORAGE_KEY);
    notifyChange();
  } catch {
    // 위와 같음
  }
}
