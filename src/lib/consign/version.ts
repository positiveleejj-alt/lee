/**
 * 수탁사업비 정리 프로그램 버전.
 * 결과 엑셀의 '설정' 시트에 기록되고, 전기 결과 파일을 올릴 때 지금 프로그램과 비교한다.
 * 화면 기능, 계산 방식, 결과 엑셀 형식이 바뀌면 올린다.
 */
export const CONSIGN_VERSION = "1.1.0";
export const CONSIGN_RELEASED = "2026-10-16";

export const CONSIGN_TITLE = "수탁사업비 정리";
export const CONSIGN_DESCRIPTION =
  "SAP에서 내려받은 엑셀을 올리면 잔여사업비 정리용·배포용 시트와 총괄표, 검증 결과, SAP 조치 목록을 만듭니다. 올린 파일은 어디로도 전송되지 않고 이 브라우저 안에서만 처리됩니다.";

/** a가 b보다 새 버전이면 1, 같으면 0, 오래됐으면 -1 */
export function compareVersion(a: string, b: string): number {
  const pa = a.split(".").map((x) => Number(x) || 0);
  const pb = b.split(".").map((x) => Number(x) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}
