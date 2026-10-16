import { PageHeader } from "@/components/ui";
import { CONSIGN_DESCRIPTION, CONSIGN_TITLE } from "@/lib/consign/version";
import { ConsignClient } from "./consign-client";

export const metadata = { title: CONSIGN_TITLE };

export default function ConsignPage() {
  return (
    <>
      <PageHeader title={CONSIGN_TITLE} description={CONSIGN_DESCRIPTION} />
      <ConsignClient />
    </>
  );
}
