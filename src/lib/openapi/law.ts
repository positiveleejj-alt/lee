import "server-only";

// 법제처 국가법령정보 공동활용 Open API (https://open.law.go.kr)
// OC 는 open.law.go.kr 에 가입한 이메일의 @ 앞부분이다. 호출하는 서버의 IP 를 등록해야 한다.

const BASE_URL = "https://www.law.go.kr/DRF";

// 법령은 자주 바뀌지 않으므로 하루 동안 캐시한다
const REVALIDATE_SECONDS = 60 * 60 * 24;

export type LawTarget = "law" | "admrul";

export const LAW_TARGET_LABEL: Record<LawTarget, string> = {
  law: "법령",
  admrul: "행정규칙",
};

export type LawSearchItem = {
  /** 법령은 법령일련번호(MST), 행정규칙은 행정규칙일련번호 */
  serial: string;
  name: string;
  kind: string;
  department: string;
  promulgationDate: string;
  enforcementDate: string;
};

export type LawSearchResult = {
  total: number;
  page: number;
  items: LawSearchItem[];
};

export type LawArticle = {
  key: string;
  isArticle: boolean;
  text: string;
};

export type LawDetail = {
  serial: string;
  name: string;
  kind: string;
  department: string;
  promulgationDate: string;
  enforcementDate: string;
  articles: LawArticle[];
};

export class LawApiError extends Error {}

export function hasLawApiKey() {
  return Boolean(process.env.LAW_API_OC?.trim());
}

function getOc() {
  const oc = process.env.LAW_API_OC?.trim();
  if (!oc) {
    throw new LawApiError("LAW_API_OC 환경변수가 없습니다. 법제처 Open API 의 OC 값을 설정하세요.");
  }
  return oc;
}

async function callDrf(path: "lawSearch.do" | "lawService.do", params: Record<string, string>) {
  const url = new URL(`${BASE_URL}/${path}`);
  url.search = new URLSearchParams({ OC: getOc(), type: "JSON", ...params }).toString();

  let res: Response;
  try {
    res = await fetch(url, { next: { revalidate: REVALIDATE_SECONDS } });
  } catch {
    throw new LawApiError("법제처 서버에 연결하지 못했습니다.");
  }
  if (!res.ok) throw new LawApiError(`법제처 API 오류 (HTTP ${res.status})`);

  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    // OC 가 틀리거나 IP 가 등록되지 않으면 JSON 대신 안내 문구(HTML)가 온다
    const plain = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    throw new LawApiError(
      `법제처 API 가 올바른 응답을 주지 않았습니다. OC 값과 서버 IP 등록을 확인하세요. ${plain.slice(0, 150)}`,
    );
  }
}

/** 결과가 한 건이면 배열이 아닌 객체로 온다 */
function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function str(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  // { content: "국토교통부", 소관부처코드: "..." } 형태
  if (typeof value === "object" && "content" in value) return str((value as { content: unknown }).content);
  return "";
}

/** 항·호·목 아래로 중첩된 본문을 줄 단위로 펼친다 */
function flattenText(node: unknown, keys: string[]): string[] {
  if (node == null) return [];
  if (typeof node === "string") return [node];
  if (Array.isArray(node)) return node.flatMap((n) => flattenText(n, keys));
  if (typeof node !== "object") return [];
  const obj = node as Record<string, unknown>;
  return keys.flatMap((k) => flattenText(obj[k], keys));
}

const BODY_KEYS = ["항내용", "항", "호내용", "호", "목내용", "목"];

export async function searchLaws({
  query,
  target = "law",
  page = 1,
  display = 20,
}: {
  query: string;
  target?: LawTarget;
  page?: number;
  display?: number;
}): Promise<LawSearchResult> {
  const data = await callDrf("lawSearch.do", {
    target,
    query,
    page: String(page),
    display: String(display),
  });

  if (target === "admrul") {
    const root = (data.AdmRulSearch ?? {}) as Record<string, unknown>;
    return {
      total: Number(root.totalCnt ?? 0),
      page: Number(root.page ?? page),
      items: toArray(root.admrul as Record<string, unknown>[]).map((r) => ({
        serial: str(r["행정규칙일련번호"]),
        name: str(r["행정규칙명"]),
        kind: str(r["행정규칙종류"]),
        department: str(r["소관부처명"]),
        promulgationDate: str(r["발령일자"]),
        enforcementDate: str(r["시행일자"]),
      })),
    };
  }

  const root = (data.LawSearch ?? {}) as Record<string, unknown>;
  return {
    total: Number(root.totalCnt ?? 0),
    page: Number(root.page ?? page),
    items: toArray(root.law as Record<string, unknown>[]).map((r) => ({
      serial: str(r["법령일련번호"]),
      name: str(r["법령명한글"]),
      kind: str(r["법령구분명"]),
      department: str(r["소관부처명"]),
      promulgationDate: str(r["공포일자"]),
      enforcementDate: str(r["시행일자"]),
    })),
  };
}

/** 법령 본문(조문) 조회. serial 은 검색 결과의 법령일련번호(MST) */
export async function getLaw(serial: string): Promise<LawDetail | null> {
  const data = await callDrf("lawService.do", { target: "law", MST: serial });
  const root = data["법령"] as Record<string, unknown> | undefined;
  if (!root) return null;

  const info = (root["기본정보"] ?? {}) as Record<string, unknown>;
  const units = toArray(
    ((root["조문"] ?? {}) as Record<string, unknown>)["조문단위"] as Record<string, unknown>[],
  );

  return {
    serial,
    name: str(info["법령명_한글"]),
    kind: str(info["법종구분"]),
    department: str(info["소관부처"]),
    promulgationDate: str(info["공포일자"]),
    enforcementDate: str(info["시행일자"]),
    articles: units.map((u, i) => ({
      key: str(u["조문키"]) || String(i),
      // '전문' 은 장·절 제목
      isArticle: str(u["조문여부"]) !== "전문",
      text: [str(u["조문내용"]), ...flattenText(u, BODY_KEYS)]
        .map((line) => line.trim())
        .filter(Boolean)
        .join("\n"),
    })),
  };
}

/** 국가법령정보센터 화면 링크 (OC 가 들어가지 않는 공개 주소) */
export function lawWebUrl(target: LawTarget, name: string) {
  const path = target === "admrul" ? "행정규칙" : "법령";
  return `https://www.law.go.kr/${path}/${encodeURIComponent(name)}`;
}
