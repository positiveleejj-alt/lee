import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { parseResult, resultPath, shareText } from "@/lib/share";
import { BreadVisual } from "@/components/bread-visual";
import { RestartButton, ShareButtons } from "./share-buttons";

export async function generateMetadata({
  searchParams,
}: PageProps<"/result">): Promise<Metadata> {
  const params = await searchParams;
  const result = parseResult(params);
  if (!result) {
    return { title: "빵 월드컵", openGraph: { images: ["/api/og"] }, twitter: { card: "summary_large_image", images: ["/api/og"] } };
  }
  const og = `/api/og?w=${result.winner.id}&r=${result.runnerUp.id}`;
  const title = `내 인생 빵은 ${result.winner.name}!`;
  const description = `${result.winner.shop} ${result.winner.name}이(가) 우승, 준우승은 ${result.runnerUp.shop} ${result.runnerUp.name}`;
  return {
    title,
    description,
    openGraph: { title, description, images: [og] },
    twitter: { card: "summary_large_image", title, description, images: [og] },
  };
}

export default function ResultPage({ searchParams }: PageProps<"/result">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-6 py-12 text-center">
      <Suspense fallback={<p className="text-stone-600 dark:text-stone-400">결과를 불러오는 중…</p>}>
        <ResultContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ResultContent({
  searchParams,
}: {
  searchParams: PageProps<"/result">["searchParams"];
}) {
  const result = parseResult(await searchParams);

  if (!result) {
    return (
      <>
        <div className="text-6xl" aria-hidden>
          🥖
        </div>
        <h1 className="text-2xl font-extrabold">결과 링크가 올바르지 않아요</h1>
        <p className="text-stone-600 dark:text-stone-400">
          링크가 잘렸거나 바뀐 것 같아요. 처음부터 다시 골라 볼까요?
        </p>
        <Link
          href="/"
          className="rounded-full bg-amber-500 px-8 py-4 text-lg font-bold text-white shadow transition hover:bg-amber-600"
        >
          다시 하기
        </Link>
      </>
    );
  }

  const { winner, runnerUp } = result;
  return (
    <>
      <p className="text-lg font-bold text-amber-700 dark:text-amber-400">🏆 내 인생 빵</p>
      <div className="flex w-full flex-col items-center gap-2 rounded-3xl border-2 border-amber-300 bg-white p-8 shadow-md dark:border-amber-600 dark:bg-stone-900">
        <BreadVisual
          key={winner.id}
          bread={winner}
          emojiClassName="text-8xl"
          photoClassName="aspect-[4/3] w-full rounded-2xl object-cover"
        />
        <h1 className="break-keep text-3xl font-extrabold">{winner.name}</h1>
        <p className="text-stone-600 dark:text-stone-400">
          {winner.shop} · {winner.region}
        </p>
      </div>
      <p className="text-stone-700 dark:text-stone-300">
        준우승 {runnerUp.emoji} {runnerUp.shop} {runnerUp.name}
      </p>
      <ShareButtons path={resultPath(winner.id, runnerUp.id)} text={shareText(winner)} />
      <RestartButton />
      <p className="break-keep text-xs text-stone-500 dark:text-stone-400">
        가게·메뉴 정보는 기사·SNS 기준이며 바뀌었을 수 있어요.
      </p>
    </>
  );
}
