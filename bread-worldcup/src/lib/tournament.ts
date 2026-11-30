import type { Bread } from "@/data/breads";
import { createFirstRound, pairNextRound, type Match, type Rng } from "./bracket";

export interface TournamentState {
  version: 1;
  /** 64, 32, 16, 8, 4, 2 */
  round: number;
  matches: Match[];
  index: number;
  winners: string[];
  champion: string | null;
  runnerUp: string | null;
}

const ROUND_LABELS: Record<number, string> = {
  64: "64강",
  32: "32강",
  16: "16강",
  8: "8강",
  4: "4강",
  2: "결승",
};

export function startTournament(breads: readonly Bread[], rng: Rng): TournamentState {
  return {
    version: 1,
    round: breads.length,
    matches: createFirstRound(breads, rng),
    index: 0,
    winners: [],
    champion: null,
    runnerUp: null,
  };
}

export function isFinished(state: TournamentState): boolean {
  return state.champion !== null;
}

export function pick(
  state: TournamentState,
  matchIndex: number,
  winnerId: string,
): TournamentState {
  if (isFinished(state) || matchIndex !== state.index) return state;
  const match = state.matches[matchIndex];
  if (!match || (winnerId !== match.a && winnerId !== match.b)) return state;

  const loserId = winnerId === match.a ? match.b : match.a;
  const winners = [...state.winners, winnerId];

  if (matchIndex + 1 < state.matches.length) {
    return { ...state, index: matchIndex + 1, winners };
  }
  if (state.round === 2) {
    return { ...state, winners, champion: winnerId, runnerUp: loserId };
  }
  return {
    ...state,
    round: state.round / 2,
    matches: pairNextRound(winners),
    index: 0,
    winners: [],
  };
}

export function progress(state: TournamentState): {
  label: string;
  current: number;
  total: number;
} {
  return {
    label: ROUND_LABELS[state.round] ?? `${state.round}강`,
    current: Math.min(state.index + 1, state.matches.length),
    total: state.matches.length,
  };
}
