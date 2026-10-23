import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { PageHeader, Card, EmptyState, Alert } from "@/components/ui";
import { fmtYmd } from "@/lib/format";
import { getLaw, lawWebUrl, LawApiError, type LawDetail } from "@/lib/openapi/law";

export const metadata = { title: "법령 본문" };

export default async function LawDetailPage({ params }: PageProps<"/law/[serial]">) {
  await requireProfile();
  const { serial } = await params;
  if (!/^\d+$/.test(serial)) notFound();

  let law: LawDetail | null = null;
  let error = "";
  try {
    law = await getLaw(serial);
  } catch (e) {
    error = e instanceof LawApiError ? e.message : "법령을 불러오지 못했습니다.";
  }

  if (!error && !law) notFound();

  return (
    <>
      <PageHeader
        title={law?.name || "법령 본문"}
        description={
          law
            ? [law.kind, law.department, `시행 ${fmtYmd(law.enforcementDate)}`, `공포 ${fmtYmd(law.promulgationDate)}`]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        actions={
          <>
            <Link href="/law" className="btn-secondary">목록</Link>
            {law && (
              <a href={lawWebUrl("law", law.name)} target="_blank" rel="noreferrer" className="btn-secondary">
                국가법령정보센터
              </a>
            )}
          </>
        }
      />

      {error && <Alert>{error}</Alert>}

      {law && (
        <Card>
          {law.articles.length === 0 ? (
            <EmptyState>조문이 없습니다.</EmptyState>
          ) : (
            <div className="divide-y divide-slate-100">
              {law.articles.map((a) =>
                a.isArticle ? (
                  <p key={a.key} className="px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-slate-800">
                    {a.text}
                  </p>
                ) : (
                  <h3 key={a.key} className="bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700">
                    {a.text}
                  </h3>
                ),
              )}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
