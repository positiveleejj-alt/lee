import { PageHeader } from "@/components/ui";
import { ConsignClient } from "./consign-client";

export const metadata = { title: "수탁사업비 정리" };

export default function ConsignPage() {
  return (
    <>
      <PageHeader
        title="수탁사업비 정리"
        description="SAP에서 내려받은 엑셀을 올리면 잔여사업비 정리용·배포용 시트와 총괄표, 검증 결과, SAP 조치 목록을 만듭니다. 파일은 서버로 전송되지 않고 이 브라우저 안에서만 처리됩니다."
      />
      <ConsignClient />
    </>
  );
}
