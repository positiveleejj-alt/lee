import "server-only";

// 알리오(ALIO) 공공기관 경영정보 Open API — 공공데이터포털(apis.data.go.kr) 경유
// 공공데이터포털 개인 인증키 하나로 활용 승인받은 알리오 API 를 모두 호출할 수 있다.

const BASE_URL = "https://apis.data.go.kr/1051000";

const REVALIDATE_SECONDS = 60 * 60;

export class AlioApiError extends Error {}

export function hasAlioApiKey() {
  return Boolean(process.env.DATA_GO_KR_SERVICE_KEY?.trim());
}

function getServiceKey() {
  const key = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!key) {
    throw new AlioApiError(
      "DATA_GO_KR_SERVICE_KEY 환경변수가 없습니다. 공공데이터포털 인증키를 설정하세요.",
    );
  }
  // 포털의 Encoding 키를 넣었으면 풀어서 쓴다 (URLSearchParams 가 다시 인코딩한다)
  return key.includes("%") ? decodeURIComponent(key) : key;
}

type AlioResponse<T> = {
  resultCode: number | string;
  resultMsg?: string;
  totalCount?: number;
  result?: T[] | T | null;
};

/**
 * 알리오 API 공통 호출. path 는 1051000 아래 경로 (예: "recruitment/list").
 * 다른 알리오 API 를 활용 신청했다면 같은 함수로 호출하면 된다.
 */
export async function alioGet<T>(
  path: string,
  params: Record<string, string | number>,
): Promise<{ total: number; items: T[] }> {
  const url = new URL(`${BASE_URL}/${path}`);
  const query = new URLSearchParams({ serviceKey: getServiceKey(), resultType: "json" });
  for (const [k, v] of Object.entries(params)) query.set(k, String(v));
  url.search = query.toString();

  let res: Response;
  try {
    res = await fetch(url, { next: { revalidate: REVALIDATE_SECONDS } });
  } catch {
    // 오류 문구에 인증키가 담긴 주소가 들어가지 않도록 원래 예외는 버린다
    throw new AlioApiError("공공데이터포털 서버에 연결하지 못했습니다.");
  }

  const text = await res.text();
  let data: AlioResponse<T>;
  try {
    data = JSON.parse(text);
  } catch {
    // 인증키 오류 등 포털 게이트웨이 오류는 XML 로 온다
    const reason =
      text.match(/<returnAuthMsg>([^<]+)<\/returnAuthMsg>/)?.[1] ??
      text.match(/<errMsg>([^<]+)<\/errMsg>/)?.[1] ??
      `HTTP ${res.status}`;
    throw new AlioApiError(`알리오 API 오류: ${reason}`);
  }

  if (String(data.resultCode) !== "200") {
    throw new AlioApiError(`알리오 API 오류: ${data.resultCode} ${data.resultMsg ?? ""}`.trim());
  }

  const result = data.result;
  const items = result == null ? [] : Array.isArray(result) ? result : [result];
  return { total: Number(data.totalCount ?? items.length), items };
}

// ---------------------------------------------------------------------------
// 공공기관 채용정보 조회서비스 (공공데이터포털 15125273)

export type AlioRecruitment = {
  recrutPblntSn: number;
  instNm: string;
  recrutPbancTtl: string;
  ncsCdNmLst: string | null;
  hireTypeNmLst: string | null;
  workRgnNmLst: string | null;
  recrutSeNm: string | null;
  recrutNope: number | null;
  pbancBgngYmd: string;
  pbancEndYmd: string;
  srcUrl: string | null;
  ongoingYn: string;
  decimalDay: number | null;
};

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

/** 접수 중인 공고 전체를 받아 온다 (최대 1,000건) */
export async function listOngoingRecruitments(): Promise<AlioRecruitment[]> {
  const all: AlioRecruitment[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { total, items } = await alioGet<AlioRecruitment>("recruitment/list", {
      ongoingYn: "Y",
      pageNo: page,
      numOfRows: PAGE_SIZE,
    });
    all.push(...items);
    if (items.length === 0 || page * PAGE_SIZE >= total) break;
  }
  return all;
}

export function recruitmentUrl(sn: number) {
  return `https://job.alio.go.kr/recruitview.do?idx=${sn}`;
}
