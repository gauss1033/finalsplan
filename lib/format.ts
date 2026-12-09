import type { NeededRange } from "./engine/scenarios";
import type { Course } from "./engine/types";

/** 91.666 → "91.7", 95 → "95". */
export const fmt1 = (n: number) => String(Math.round(n * 10) / 10);

export const pct = (w: number) => `${Math.round(w * 100)}%`;

export type NeededTone = "guaranteed" | "needed" | "out-of-reach" | "mixed";

/** Text for one letter's needed score, collapsing a weight range when the weight is unsure. */
export function describeNeeded(row: NeededRange): { label: string; tone: NeededTone } {
  const statuses = new Set(row.byWeight.map((b) => b.status));
  if (statuses.size === 1) {
    const [s] = statuses;
    if (s === "guaranteed") return { label: "Guaranteed", tone: "guaranteed" };
    if (s === "out-of-reach") return { label: "Out of reach", tone: "out-of-reach" };
    if (row.byWeight.length === 1 || fmt1(row.min) === fmt1(row.max)) {
      return { label: fmt1(row.max), tone: "needed" };
    }
    return { label: `${fmt1(row.min)}–${fmt1(row.max)}`, tone: "needed" };
  }
  const lo = row.min <= 0 ? "0" : fmt1(row.min);
  const hi = row.max > 100 ? "100+" : fmt1(row.max);
  return { label: `${lo}–${hi}`, tone: "mixed" };
}

/** The letters worth showing on a card: reachable ones down to the first guaranteed one. */
export function relevantRows(rows: NeededRange[], max = 3): NeededRange[] {
  const out: NeededRange[] = [];
  for (const r of rows) {
    if (r.min > 100) continue;
    out.push(r);
    if (r.max <= 0 || out.length >= max) break;
  }
  return out;
}

export function currentLabel(course: Course, estimatedValue: number): string {
  return course.current.kind === "percent"
    ? `${fmt1(course.current.value)}%`
    : `${course.current.letter} ≈ ${fmt1(estimatedValue)}%`;
}

export function weightLabel(course: Course): string {
  return course.finalWeight.kind === "known" ? pct(course.finalWeight.value) : "not sure";
}
