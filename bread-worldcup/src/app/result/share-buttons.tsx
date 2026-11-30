"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { clearState } from "@/lib/storage";
import { shareResult } from "@/lib/share";

const primary =
  "rounded-full bg-amber-500 px-8 py-4 text-lg font-bold text-white shadow transition hover:bg-amber-600 active:scale-95";
const secondary =
  "rounded-full border-2 border-amber-300 px-8 py-3 text-base font-semibold transition hover:bg-amber-100 active:scale-95 dark:border-stone-600 dark:hover:bg-stone-800";

export function ShareButtons({ path, text }: { path: string; text: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [manualUrl, setManualUrl] = useState<string | null>(null);

  const onShare = async () => {
    const url = window.location.origin + path;
    const outcome = await shareResult(url, text, {
      share: typeof navigator.share === "function" ? navigator.share.bind(navigator) : undefined,
      clipboard: navigator.clipboard,
    });
    setMessage(outcome === "copied" ? "링크를 복사했어요!" : null);
    setManualUrl(outcome === "manual" ? url : null);
  };

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <button type="button" onClick={onShare} className={primary}>
        결과 공유하기
      </button>
      <p role="status" className="min-h-6 text-sm text-amber-700 dark:text-amber-400">
        {message}
      </p>
      {manualUrl && (
        <label className="flex w-full flex-col gap-1 text-sm">
          <span>아래 링크를 복사해서 공유하세요</span>
          <input
            readOnly
            value={manualUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-lg border border-amber-300 bg-white p-2 text-stone-900"
          />
        </label>
      )}
    </div>
  );
}

export function RestartButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className={secondary}
      onClick={() => {
        clearState();
        router.push("/play");
      }}
    >
      다시 하기
    </button>
  );
}
