"use client";

import { useActionState, useRef } from "react";
import { Card } from "@/components/ui";
import { ACCOUNT_TYPE_LABEL, type AccountType, type AllocationRule } from "@/lib/types";
import { saveAccount } from "./actions";

const TYPES: AccountType[] = ["asset", "liability", "equity", "revenue", "expense"];

export function AccountForm({ rules }: { rules: AllocationRule[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(saveAccount, undefined);

  return (
    <Card title="계정과목 등록">
      <form
        ref={formRef}
        action={async (fd) => {
          await action(fd);
          formRef.current?.reset();
        }}
        className="space-y-3 p-4"
      >
        <div>
          <label className="label" htmlFor="acc-code">계정코드</label>
          <input id="acc-code" name="code" className="input font-mono" placeholder="5100" required />
        </div>
        <div>
          <label className="label" htmlFor="acc-name">계정명</label>
          <input id="acc-name" name="name" className="input" placeholder="급여" required />
        </div>
        <div>
          <label className="label" htmlFor="acc-type">계정구분</label>
          <select id="acc-type" name="type" className="input" defaultValue="expense">
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {ACCOUNT_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="acc-category">보고서 그룹</label>
          <input id="acc-category" name="category" className="input" placeholder="인건비" />
        </div>
        <div>
          <label className="label" htmlFor="acc-rule">배부기준 (수익·비용만 적용)</label>
          <select id="acc-rule" name="allocation_rule_id" className="input" defaultValue="">
            <option value="">기본 배부기준 사용</option>
            {rules.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="acc-sort">정렬순서</label>
          <input id="acc-sort" name="sort_order" type="number" className="input" defaultValue={0} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="is_active" defaultChecked className="size-4" />
          사용
        </label>

        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.message && <p className="text-sm text-emerald-700">{state.message}</p>}

        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? "저장 중..." : "등록"}
        </button>
      </form>
    </Card>
  );
}
