import type { NeededRange } from "@/lib/engine/scenarios";
import type { NeededStatus } from "@/lib/engine/types";
import { describeNeeded, fmt1, pct } from "@/lib/format";

function cell(needed: number, status: NeededStatus) {
  if (status === "guaranteed") return <span className="text-accent">Guaranteed</span>;
  if (status === "out-of-reach") return <span className="text-muted">Out of reach</span>;
  return <span className="font-semibold">{fmt1(needed)}</span>;
}

/** Final score needed per letter. One column per weight when the weight is unsure. */
export function NeededScoresTable({ rows, compact = false }: { rows: NeededRange[]; compact?: boolean }) {
  const multi = rows[0]?.byWeight.length > 1;
  const shown = compact ? trim(rows) : rows;
  return (
    <table className="w-full text-sm tabular-nums">
      <thead>
        <tr className="text-left text-xs text-muted">
          <th className="py-1.5 font-medium">Grade</th>
          {multi ? (
            rows[0].byWeight.map((b) => (
              <th key={b.weight} className="py-1.5 text-right font-medium">
                if final is {pct(b.weight)}
              </th>
            ))
          ) : (
            <th className="py-1.5 text-right font-medium">Score needed on final</th>
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {shown.map((row) => {
          const d = describeNeeded(row);
          return (
            <tr key={row.letter} className={d.tone === "out-of-reach" || d.tone === "guaranteed" ? "opacity-70" : ""}>
              <td className="py-2 font-medium">{row.letter}</td>
              {row.byWeight.map((b) => (
                <td key={b.weight} className="py-2 text-right">
                  {cell(b.needed, b.status)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Keep one out-of-reach row above, the reachable ones, and one guaranteed row below. */
function trim(rows: NeededRange[]): NeededRange[] {
  const first = rows.findIndex((r) => r.min <= 100);
  if (first === -1) return rows.slice(-1);
  const lastGuaranteed = rows.findIndex((r) => r.min <= 0);
  const start = Math.max(0, first - 1);
  const end = lastGuaranteed === -1 ? rows.length : lastGuaranteed + 1;
  return rows.slice(start, end);
}
