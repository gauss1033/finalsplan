import { toMin } from "./clock";

const DAY = 24 * 60;

export interface Crunch {
  /** Course ids of the exams that fall within one 24-hour window, earliest first. */
  courseIds: string[];
  start: string;
  end: string;
}

/**
 * Groups of 3+ exams within 24 hours (start to start). Overlapping windows are merged so a
 * run of four exams produces one warning, not two.
 */
export function findCrunches(exams: { courseId: string; examAt: string }[]): Crunch[] {
  const sorted = [...exams].sort((a, b) => toMin(a.examAt) - toMin(b.examAt));
  const out: Crunch[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const t0 = toMin(sorted[i].examAt);
    let j = i;
    while (j + 1 < sorted.length && toMin(sorted[j + 1].examAt) - t0 < DAY) j++;
    if (j - i + 1 < 3) continue;
    const group = sorted.slice(i, j + 1);
    const prev = out[out.length - 1];
    if (prev && prev.courseIds.includes(group[0].courseId)) {
      for (const e of group) if (!prev.courseIds.includes(e.courseId)) prev.courseIds.push(e.courseId);
      prev.end = group[group.length - 1].examAt;
    } else {
      out.push({ courseIds: group.map((e) => e.courseId), start: group[0].examAt, end: group[group.length - 1].examAt });
    }
  }
  return out;
}
