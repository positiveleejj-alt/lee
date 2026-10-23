import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { PageHeader, Card, EmptyState, Alert } from "@/components/ui";
import { fmtYmd } from "@/lib/format";
import {
  hasLawApiKey,
  lawWebUrl,
  searchLaws,
  LawApiError,
  LAW_TARGET_LABEL,
  type LawSearchResult,
  type LawTarget,
} from "@/lib/openapi/law";

export const metadata = { title: "법령 검색" };

// 구분회계 업무에서 자주 찾는 법령
const QUICK_QUERIES: { target: LawTarget; query: string }[] = [
  { target: "law", query: "공공기관의 운영에 관한 법률" },
  { target: "law", query: "국가철도공단법" },
  { target: "law", query: "철도산업발전기본법" },
  { target: "admrul", query: "공기업ㆍ준정부기관 회계사무규칙" },
  { target: "admrul", query: "공기업ㆍ준정부기관 회계기준" },
];

const DISPLAY = 20;

export default async function LawSearchPage({ searchParams }: PageProps<"/law">) {
  await requireProfile();
  const sp = await searchParams;
  const query = typeof sp.q === "string" ? sp.q.trim() : "";
  const target: LawTarget = sp.target === "admrul" ? "admrul" : "law";
  const page = Math.max(1, Number(sp.page) || 1);

  const configured = hasLawApiKey();
  let result: LawSearchResult | null = null;
  let error = "";

  if (configured && query) {
    try {
      result = await searchLaws({ query, target, page, display: DISPLAY });
    } catch (e) {
      error = e instanceof LawApiError ? e.message : "법령 검색 중 오류가 발생했습니다.";
    }
  }

  const lastPage = result ? Math.max(1, Math.ceil(result.total / DISPLAY)) : 1;
  const pageHref = (p: number) =>
    `/law?${new URLSearchParams({ q: query, target, page: String(p) }).toString()}`;

  return (
    <>
      <PageHeader title="법령 검색" description="법제처 국가법령정보 Open API 로 현행 법령과 행정규칙을 조회합니다." />

      {!configured && (
        <Alert kind="info">
          법제처 Open API 가 연결되지 않았습니다. 환경변수 <code>LAW_API_OC</code> 를 설정한 뒤 재배포하세요.
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}

      <form className="mb-3 flex flex-wrap items-end gap-2">
        <div>
          <label className="label" htmlFor="target">구분</label>
          <select id="target" name="target" defaultValue={target} className="input w-32">
            <option value="law">{LAW_TARGET_LABEL.law}</option>
            <option value="admrul">{LAW_TARGET_LABEL.admrul}</option>
          </select>
        </div>
        <div className="min-w-64 flex-1">
          <label className="label" htmlFor="q">검색어</label>
          <input id="q" name="q" defaultValue={query} placeholder="법령명" className="input" />
        </div>
        <button type="submit" className="btn-primary" disabled={!configured}>
          검색
        </button>
      </form>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {QUICK_QUERIES.map((item) => (
          <Link
            key={item.query}
            href={`/law?${new URLSearchParams({ q: item.query, target: item.target }).toString()}`}
            className="btn-secondary btn-sm"
          >
            {item.query}
          </Link>
        ))}
      </div>

      {result && (
        <Card title={`${LAW_TARGET_LABEL[target]} 검색 결과 ${result.total.toLocaleString()}건`}>
          {result.items.length === 0 ? (
            <EmptyState>검색 결과가 없습니다.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{LAW_TARGET_LABEL[target]}명</th>
                    <th>종류</th>
                    <th>소관부처</th>
                    <th>{target === "admrul" ? "발령일자" : "공포일자"}</th>
                    <th>시행일자</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((item) => (
                    <tr key={item.serial}>
                      <td className="font-medium">
                        {target === "law" ? (
                          <Link href={`/law/${item.serial}`} className="text-slate-900 hover:underline">
                            {item.name}
                          </Link>
                        ) : (
                          item.name
                        )}
                      </td>
                      <td className="whitespace-nowrap">{item.kind}</td>
                      <td className="whitespace-nowrap">{item.department}</td>
                      <td className="whitespace-nowrap">{fmtYmd(item.promulgationDate)}</td>
                      <td className="whitespace-nowrap">{fmtYmd(item.enforcementDate)}</td>
                      <td className="text-right">
                        <a
                          href={lawWebUrl(target, item.name)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-secondary btn-sm"
                        >
                          법령정보센터
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {lastPage > 1 && (
            <div className="flex items-center justify-center gap-2 border-t border-slate-200 px-4 py-2 text-sm">
              {page > 1 && <Link href={pageHref(page - 1)} className="btn-secondary btn-sm">이전</Link>}
              <span className="text-slate-500">
                {page} / {lastPage}
              </span>
              {page < lastPage && <Link href={pageHref(page + 1)} className="btn-secondary btn-sm">다음</Link>}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
