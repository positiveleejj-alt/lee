"use client";

import { useRef } from "react";
import type { AllocationRule } from "@/lib/types";
import { updateAccountRule } from "./actions";

export function AccountRuleSelect({
  accountId,
  value,
  rules,
  defaultRuleName,
}: {
  accountId: string;
  value: string | null;
  rules: AllocationRule[];
  defaultRuleName?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={updateAccountRule}>
      <input type="hidden" name="id" value={accountId} />
      <select
        name="allocation_rule_id"
        defaultValue={value ?? ""}
        className="input py-1 text-xs"
        onChange={() => formRef.current?.requestSubmit()}
      >
        <option value="">기본 ({defaultRuleName ?? "미설정"})</option>
        {rules.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </form>
  );
}
