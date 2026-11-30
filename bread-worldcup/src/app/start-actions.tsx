"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearState, loadState } from "@/lib/storage";
import { isFinished, progress } from "@/lib/tournament";
import { useHydrated } from "@/lib/use-hydrated";

const primary =
  "rounded-full bg-amber-500 px-8 py-4 text-lg font-bold text-white shadow transition hover:bg-amber-600 active:scale-95";
const secondary =
  "rounded-full border-2 border-amber-300 px-8 py-3 text-base font-semibold transition hover:bg-amber-100 active:scale-95 dark:border-stone-600 dark:hover:bg-stone-800";

export function StartActions() {
  const router = useRouter();
  const hydrated = useHydrated();
  const saved = hydrated ? loadState() : null;
  const inProgress = saved && !isFinished(saved) ? saved : null;

  const startNew = () => {
    clearState();
    router.push("/play");
  };

  if (inProgress) {
    const p = progress(inProgress);
    return (
      <div className="flex w-full flex-col items-center gap-3">
        <Link href="/play" className={primary}>
          이어하기 ({p.label} {p.current}/{p.total})
        </Link>
        <button type="button" onClick={startNew} className={secondary}>
          새로 시작
        </button>
      </div>
    );
  }
  return (
    <button type="button" onClick={startNew} className={primary}>
      시작하기
    </button>
  );
}
