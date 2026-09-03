import { periodLabel } from "@/lib/format";
import type { FiscalPeriod } from "@/lib/types";

export function ReportFilter({
  periods,
  period,
  cumulative,
  csvHref,
  showCumulative = true,
}: {
  periods: FiscalPeriod[];
  period: FiscalPeriod;
  cumulative: boolean;
  csvHref: string;
  showCumulative?: boolean;
}) {
  return (
    <form className="mb-4 flex flex-wrap items-end gap-2 print:hidden">
      <div>
        <label className="label" htmlFor="period">회계기간</label>
        <select id="period" name="period" defaultValue={period.id} className="input w-44">
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {periodLabel(p)}
            </option>
          ))}
        </select>
      </div>
      {showCumulative && (
        <div>
          <label className="label" htmlFor="mode">조회방식</label>
          <select id="mode" name="mode" defaultValue={cumulative ? "cumulative" : "month"} className="input w-32">
            <option value="month">당월</option>
            <option value="cumulative">누계</option>
          </select>
        </div>
      )}
      <button type="submit" className="btn-secondary">조회</button>
      <a href={csvHref} className="btn-secondary">CSV 내려받기</a>
    </form>
  );
}
