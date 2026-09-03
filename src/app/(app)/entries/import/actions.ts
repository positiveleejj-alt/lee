"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireWriter } from "@/lib/auth";
import { toStr } from "@/lib/format";

export type ImportState =
  | { error?: string; message?: string; rowErrors?: string[] }
  | undefined;

/** 따옴표를 지원하는 최소 CSV 파서 */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  const clean = text.replace(/^﻿/, "");

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

const num = (s: string) => {
  const n = Number(String(s).replace(/[,\s₩]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : NaN;
};

export async function importCsv(_prev: ImportState, formData: FormData): Promise<ImportState> {
  try {
    await requireWriter();
    const supabase = await createClient();

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { error: "CSV 파일을 선택하세요." };
    }
    if (file.size > 5 * 1024 * 1024) {
      return { error: "파일이 너무 큽니다. 5MB 이하로 나누어 업로드하세요." };
    }

    const periodId = toStr(formData.get("period_id"));
    if (!periodId) return { error: "회계기간을 선택하세요." };

    const postNow = formData.get("post_now") === "on";
    const rows = parseCsv(await file.text());
    if (rows.length < 2) return { error: "데이터 행이 없습니다." };

    // 헤더: 전표일자, 적요, 계정코드, 구분코드, 차변, 대변, 라인적요
    const body = rows.slice(1);

    const [{ data: accountData }, { data: segmentData }, { data: period }] = await Promise.all([
      supabase.from("accounts").select("id, code"),
      supabase.from("segments").select("id, code"),
      supabase
        .from("fiscal_periods")
        .select("id, start_date, end_date, status")
        .eq("id", periodId)
        .maybeSingle(),
    ]);

    if (!period) return { error: "회계기간을 찾을 수 없습니다." };
    if (period.status === "closed") return { error: "마감된 회계기간에는 업로드할 수 없습니다." };

    const accountByCode = new Map((accountData ?? []).map((a) => [a.code.trim(), a.id]));
    const segmentByCode = new Map(
      (segmentData ?? []).map((s) => [s.code.trim().toUpperCase(), s.id]),
    );

    // 전표일자 + 적요 기준으로 전표를 묶는다
    interface Group {
      entry_date: string;
      description: string;
      lines: {
        account_id: string;
        segment_id: string;
        debit: number;
        credit: number;
        memo: string | null;
      }[];
    }
    const groups = new Map<string, Group>();
    const rowErrors: string[] = [];

    body.forEach((cols, idx) => {
      const lineNo = idx + 2;
      const [rawDate, desc = "", acctCode = "", segCode = "", rawDebit = "", rawCredit = "", memo = ""] =
        cols.map((c) => c.trim());

      const date = rawDate?.replace(/[./]/g, "-");
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        rowErrors.push(`${lineNo}행: 전표일자 형식이 올바르지 않습니다 (YYYY-MM-DD).`);
        return;
      }
      if (date < period.start_date || date > period.end_date) {
        rowErrors.push(`${lineNo}행: 전표일자가 선택한 회계기간을 벗어났습니다.`);
        return;
      }
      const accountId = accountByCode.get(acctCode);
      if (!accountId) {
        rowErrors.push(`${lineNo}행: 계정코드 '${acctCode}' 를 찾을 수 없습니다.`);
        return;
      }
      const segmentId = segmentByCode.get(segCode.toUpperCase());
      if (!segmentId) {
        rowErrors.push(`${lineNo}행: 구분코드 '${segCode}' 를 찾을 수 없습니다.`);
        return;
      }
      const debit = rawDebit === "" ? 0 : num(rawDebit);
      const credit = rawCredit === "" ? 0 : num(rawCredit);
      if (Number.isNaN(debit) || Number.isNaN(credit)) {
        rowErrors.push(`${lineNo}행: 금액이 숫자가 아닙니다.`);
        return;
      }
      if (debit < 0 || credit < 0) {
        rowErrors.push(`${lineNo}행: 금액은 0 이상이어야 합니다.`);
        return;
      }
      if (debit > 0 && credit > 0) {
        rowErrors.push(`${lineNo}행: 차변과 대변을 동시에 입력할 수 없습니다.`);
        return;
      }
      if (debit === 0 && credit === 0) {
        rowErrors.push(`${lineNo}행: 차변 또는 대변 금액을 입력하세요.`);
        return;
      }

      const key = `${date}|${desc}`;
      const group = groups.get(key) ?? { entry_date: date, description: desc, lines: [] };
      group.lines.push({
        account_id: accountId,
        segment_id: segmentId,
        debit,
        credit,
        memo: memo || null,
      });
      groups.set(key, group);
    });

    if (rowErrors.length > 0) {
      return {
        error: `${rowErrors.length}건의 오류가 있어 업로드를 중단했습니다. 오류를 수정한 후 다시 시도하세요.`,
        rowErrors: rowErrors.slice(0, 20),
      };
    }

    // 전표 단위 차대 검증
    for (const [key, g] of groups) {
      const debit = g.lines.reduce((s, l) => s + l.debit, 0);
      const credit = g.lines.reduce((s, l) => s + l.credit, 0);
      if (debit !== credit) {
        rowErrors.push(
          `전표 [${key}]: 차변 ${debit.toLocaleString("ko-KR")} / 대변 ${credit.toLocaleString("ko-KR")} 불일치`,
        );
      }
    }
    if (rowErrors.length > 0) {
      return {
        error: "차변과 대변이 일치하지 않는 전표가 있어 업로드를 중단했습니다.",
        rowErrors: rowErrors.slice(0, 20),
      };
    }

    let created = 0;
    let lineCount = 0;
    for (const g of groups.values()) {
      const { data: entry, error: entryError } = await supabase
        .from("journal_entries")
        .insert({
          entry_date: g.entry_date,
          period_id: periodId,
          description: g.description || null,
          source: "import",
          status: "draft",
        })
        .select("id")
        .single();

      if (entryError || !entry) {
        return {
          error: `전표 생성 실패 (${g.entry_date} ${g.description}): ${entryError?.message}`,
          message: created > 0 ? `${created}건은 이미 저장되었습니다.` : undefined,
        };
      }

      const { error: lineError } = await supabase
        .from("journal_lines")
        .insert(g.lines.map((l, i) => ({ ...l, entry_id: entry.id, line_no: i + 1 })));

      if (lineError) {
        await supabase.from("journal_entries").delete().eq("id", entry.id);
        return { error: `분개 저장 실패: ${lineError.message}` };
      }

      if (postNow) await supabase.rpc("post_entry", { p_entry_id: entry.id });
      created += 1;
      lineCount += g.lines.length;
    }

    revalidatePath("/entries");
    return {
      message: `전표 ${created}건 (분개 ${lineCount}행)을 ${postNow ? "승인 상태로 " : "임시 상태로 "}업로드했습니다.`,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "업로드에 실패했습니다." };
  }
}
