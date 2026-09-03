"use client";

import { useActionState, useRef } from "react";
import { Card } from "@/components/ui";
import { saveSegment } from "./actions";

export function SegmentForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(saveSegment, undefined);

  return (
    <Card title="구분단위 등록">
      <form
        ref={formRef}
        action={async (fd) => {
          await action(fd);
          formRef.current?.reset();
        }}
        className="space-y-3 p-4"
      >
        <div>
          <label className="label" htmlFor="seg-code">코드</label>
          <input id="seg-code" name="code" className="input font-mono" placeholder="HSR" required />
        </div>
        <div>
          <label className="label" htmlFor="seg-name">명칭</label>
          <input id="seg-name" name="name" className="input" placeholder="고속철도" required />
        </div>
        <div>
          <label className="label" htmlFor="seg-kind">구분</label>
          <select id="seg-kind" name="kind" className="input" defaultValue="business">
            <option value="business">사업단위 (배부받는 단위)</option>
            <option value="common">공통 (배부하는 단위)</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="seg-desc">설명</label>
          <input id="seg-desc" name="description" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="seg-sort">정렬순서</label>
          <input id="seg-sort" name="sort_order" type="number" className="input" defaultValue={0} />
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
