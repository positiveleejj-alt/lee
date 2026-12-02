"use client";

import type { Bread } from "@/data/breads";
import { BreadVisual } from "./bread-visual";

export function BreadCard({
  bread,
  onPick,
  disabled,
}: {
  bread: Bread;
  onPick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-label={`${bread.shop} ${bread.name}`}
      className="flex min-h-40 flex-1 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-amber-200 bg-white p-5 text-center shadow-sm transition active:scale-[0.98] enabled:hover:border-amber-400 enabled:hover:shadow-md disabled:opacity-60 md:min-h-80 dark:border-stone-700 dark:bg-stone-900 dark:enabled:hover:border-amber-500"
    >
      <BreadVisual
        key={bread.id}
        bread={bread}
        emojiClassName="text-6xl md:text-8xl"
        photoClassName="aspect-[4/3] w-full rounded-2xl object-cover"
      />
      <span className="break-keep text-xl font-bold leading-snug md:text-2xl">
        {bread.name}
      </span>
      <span className="text-sm text-stone-600 dark:text-stone-400">
        {bread.shop} · {bread.region}
      </span>
    </button>
  );
}
