"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BREADS, getBread } from "@/data/breads";
import { BreadCard } from "@/components/bread-card";
import { resultPath } from "@/lib/share";
import { createPickGuard } from "@/lib/pick-guard";
import { loadState, saveState } from "@/lib/storage";
import { isFinished, pick, progress, startTournament } from "@/lib/tournament";
import { useHydrated } from "@/lib/use-hydrated";

export function PlayClient() {
  const hydrated = useHydrated();
  // Cache Components는 떠난 화면을 숨겨 두고 상태를 보존한다. 새로 이동해 들어올 때(다시 하기·새로 시작)는
  // bfcacheId가 바뀌므로 key로 Game을 새로 만들고, 뒤로/앞으로 가기에서는 진행 상태를 그대로 되살린다.
  const { bfcacheId } = useRouter();
  return hydrated ? (
    <Game key={bfcacheId} />
  ) : (
    <p className="m-auto p-8 text-stone-600 dark:text-stone-400">빵 굽는 중…</p>
  );
}

function Game() {
  const router = useRouter();
  const [state, setState] = useState(
    () => loadState() ?? startTournament(BREADS, Math.random),
  );
  const finished = isFinished(state);
  // 더블탭·길게 누른 키로 한 번에 두 매치가 넘어가지 않게 한다.
  const [accept] = useState(() => createPickGuard(300));

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (state.champion && state.runnerUp) {
      router.replace(resultPath(state.champion, state.runnerUp));
    }
  }, [state.champion, state.runnerUp, router]);

  // 렌더 시점의 매치 번호를 붙여 보내므로, 같은 카드를 연달아 눌러도 한 번만 반영된다.
  const matchIndex = state.index;
  const choose = (id: string) => {
    if (accept()) setState((prev) => pick(prev, matchIndex, id));
  };

  const match = state.matches[state.index];
  const a = getBread(match.a);
  const b = getBread(match.b);

  useEffect(() => {
    if (!a || !b || finished) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const id = e.key === "ArrowLeft" ? a.id : e.key === "ArrowRight" ? b.id : null;
      if (id && accept()) setState((prev) => pick(prev, matchIndex, id));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [a, b, matchIndex, finished, accept]);

  if (!a || !b) return null;
  const p = progress(state);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-5 md:py-10">
      <header className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h1 className="text-2xl font-extrabold">{p.label}</h1>
          <span className="text-lg tabular-nums text-stone-600 dark:text-stone-400">
            {p.current}/{p.total}
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-amber-100 dark:bg-stone-800"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={p.total}
          aria-valuenow={p.current}
          aria-label={`${p.label} 진행도`}
        >
          <div
            className="h-full rounded-full bg-amber-500 transition-all"
            style={{ width: `${(p.current / p.total) * 100}%` }}
          />
        </div>
      </header>
      {finished ? (
        <p className="m-auto p-8">결과를 보러 가는 중…</p>
      ) : (
        <section className="flex flex-1 flex-col gap-3 md:flex-row md:gap-5">
          <BreadCard bread={a} onPick={() => choose(a.id)} />
          <span className="self-center text-lg font-black text-amber-600" aria-hidden>
            VS
          </span>
          <BreadCard bread={b} onPick={() => choose(b.id)} />
        </section>
      )}
    </main>
  );
}
