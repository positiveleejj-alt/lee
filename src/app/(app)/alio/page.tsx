import { requireProfile } from "@/lib/auth";
import { PageHeader, Card, EmptyState, Alert } from "@/components/ui";
import { fmtYmd } from "@/lib/format";
import {
  hasAlioApiKey,
  listOngoingRecruitments,
  recruitmentUrl,
  AlioApiError,
  type AlioRecruitment,
} from "@/lib/openapi/alio";

export const metadata = { title: "알리오 채용정보" };

const MAX_ROWS = 300;

function splitList(value: string | null) {
  return (value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
}

export default async function AlioPage({ searchParams }: PageProps<"/alio">) {
  await requireProfile();
  const sp = await searchParams;
  const keyword = typeof sp.q === "string" ? sp.q.trim() : "";
  const ncs = typeof sp.ncs === "string" ? sp.ncs : "";
  const region = typeof sp.region === "string" ? sp.region : "";

  const configured = hasAlioApiKey();
  let all: AlioRecruitment[] = [];
  let error = "";

  if (configured) {
    try {
      all = await listOngoingRecruitments();
    } catch (e) {
      error = e instanceof AlioApiError ? e.message : "알리오 정보를 불러오지 못했습니다.";
    }
  }

  const ncsOptions = [...new Set(all.flatMap((r) => splitList(r.ncsCdNmLst)))].sort();
  const regionOptions = [...new Set(all.flatMap((r) => splitList(r.workRgnNmLst)))].sort();

  const filtered = all
    .filter((r) => {
      if (keyword && !`${r.instNm} ${r.recrutPbancTtl}`.includes(keyword)) return false;
      if (ncs && !splitList(r.ncsCdNmLst).includes(ncs)) return false;
      if (region && !splitList(r.workRgnNmLst).includes(region)) return false;
      return true;
    })
    .sort((a, b) => a.pbancEndYmd.localeCompare(b.pbancEndYmd));

  return (
    <>
      <PageHeader
        title="알리오 채용정보"
        description="공공데이터포털의 알리오 공공기관 채용정보 API 로 접수 중인 공고를 조회합니다. (1시간 캐시)"
      />

      {!configured && (
        <Alert kind="info">
          알리오 API 가 연결되지 않았습니다. 환경변수 <code>DATA_GO_KR_SERVICE_KEY</code> 를 설정한 뒤 재배포하세요.
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}

      <form className="mb-4 flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1">
          <label className="label" htmlFor="q">기관명·공고명</label>
          <input id="q" name="q" defaultValue={keyword} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="ncs">직무(NCS)</label>
          <select id="ncs" name="ncs" defaultValue={ncs} className="input w-44">
            <option value="">전체</option>
            {ncsOptions.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="region">근무지</label>
          <select id="region" name="region" defaultValue={region} className="input w-32">
            <option value="">전체</option>
            {regionOptions.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-secondary" disabled={!configured}>조회</button>
      </form>

      {configured && !error && (
        <Card title={`접수 중 공고 ${filtered.length.toLocaleString()}건`}>
          {filtered.length === 0 ? (
            <EmptyState>조건에 맞는 공고가 없습니다.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>기관</th>
                    <th>공고명</th>
                    <th>직무</th>
                    <th>고용형태</th>
                    <th>근무지</th>
                    <th className="text-right">인원</th>
                    <th>접수기간</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, MAX_ROWS).map((r) => (
                    <tr key={r.recrutPblntSn}>
                      <td className="whitespace-nowrap">{r.instNm}</td>
                      <td>
                        <a
                          href={recruitmentUrl(r.recrutPblntSn)}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-slate-900 hover:underline"
                        >
                          {r.recrutPbancTtl}
                        </a>
                      </td>
                      <td className="text-xs text-slate-600">{r.ncsCdNmLst}</td>
                      <td className="text-xs text-slate-600">{r.hireTypeNmLst}</td>
                      <td className="text-xs text-slate-600">{r.workRgnNmLst}</td>
                      <td className="num">{r.recrutNope ?? ""}</td>
                      <td className="whitespace-nowrap text-xs">
                        {fmtYmd(r.pbancBgngYmd)} ~ {fmtYmd(r.pbancEndYmd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filtered.length > MAX_ROWS && (
            <p className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500">
              {MAX_ROWS}건까지만 표시합니다. 검색 조건을 좁혀 보세요.
            </p>
          )}
        </Card>
      )}
    </>
  );
}
