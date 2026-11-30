import { StartActions } from "./start-actions";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <div className="text-7xl" aria-hidden>
        🥐🥖🥯
      </div>
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl font-extrabold tracking-tight">빵 월드컵</h1>
        <p className="break-keep text-lg text-stone-700 dark:text-stone-300">
          성수·망원·안국부터 대전, 군산, 광주까지. 전국 빵집 64곳의 대표 빵 중에서
          내 인생 빵을 골라 보세요.
        </p>
      </div>
      <StartActions />
      <p className="break-keep text-sm text-stone-500 dark:text-stone-400">
        64강부터 결승까지 63번만 고르면 끝나요.
      </p>
    </main>
  );
}
