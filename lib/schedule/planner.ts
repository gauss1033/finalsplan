import { addDays, ceilTo, dateOfMin, floorTo, fromMin, toMin } from "./clock";
import { BREAK, buildDay, END_BEFORE_EXAM, GRID, placeableMinutes, type DayInfo } from "./days";
import type { PlanCourse, PlanInput, Shortfall, StoredPlan, StudyBlock } from "./types";

export const MIN_BLOCK = 60;
export const MAX_BLOCK = 90;
/** Per-course daily cap when two or more courses share the day (mix courses, no all-day cram). */
export const DAILY_CAP_SHARED = 180;
/** Per-course daily cap when it's the only course left. */
export const DAILY_CAP_ALONE = 240;
/** Leftovers smaller than this are rounding noise, not a real cut. */
const NOISE = 30;

/** Split minutes (a multiple of 30, ≥ 60) into 60–90 minute blocks. 210 → [90, 60, 60]. */
export function splitIntoBlocks(minutes: number): number[] {
  if (minutes < MIN_BLOCK) return [];
  const n = Math.ceil(minutes / MAX_BLOCK);
  const base = Math.max(MIN_BLOCK, floorTo(minutes / n, 30));
  const sizes = Array<number>(n).fill(base);
  let extra = minutes - base * n;
  for (let i = 0; extra >= 30 && i < n; i++) {
    const add = Math.min(MAX_BLOCK - sizes[i], floorTo(extra, 30));
    sizes[i] += add;
    extra -= add;
  }
  return sizes;
}

/** Round a desired amount to something blockable: 0, or a multiple of 30 that's at least 60. */
function blockable(x: number, roundUp = false): number {
  if (x < 45 && !roundUp) return 0;
  const r = roundUp ? ceilTo(x, 30) : Math.round(x / 30) * 30;
  return Math.max(MIN_BLOCK, r);
}

/** Blocks that stay put when re-planning: anything marked, and anything already started. */
export function keptBlocks(blocks: StudyBlock[], now: number, courseIds?: Set<string>): StudyBlock[] {
  return blocks.filter(
    (b) => (b.status !== "planned" || toMin(b.start) < now) && (!courseIds || courseIds.has(b.courseId)),
  );
}

/** Minutes already accounted for per course: done, plus started/past blocks nobody marked (assumed done). */
export function accountedMinutes(kept: StudyBlock[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of kept) if (b.status !== "skipped") out[b.courseId] = (out[b.courseId] ?? 0) + b.minutes;
  return out;
}

interface Horizon {
  days: DayInfo[];
  /** usable[k][courseId]: can this course use day k (≥ 60 free minutes before its deadline)? */
  usable: Record<string, boolean>[];
  deadline: Record<string, number>;
}

function horizon(input: PlanInput, kept: StudyBlock[]): Horizon {
  const deadline: Record<string, number> = {};
  for (const c of input.courses) deadline[c.id] = toMin(c.examAt) - END_BEFORE_EXAM;
  const last = Math.max(...input.courses.map((c) => toMin(c.examAt)), input.now);
  const days: DayInfo[] = [];
  for (let d = dateOfMin(input.now); d <= dateOfMin(last); d = addDays(d, 1)) days.push(buildDay(d, input, kept));
  const usable = days.map((day) => {
    const row: Record<string, boolean> = {};
    for (const c of input.courses) {
      row[c.id] = day.capacity >= MIN_BLOCK && placeableMinutes(day.free, deadline[c.id]) >= MIN_BLOCK;
    }
    return row;
  });
  return { days, usable, deadline };
}

function usableDaysFrom(h: Horizon, k: number, id: string): number {
  let n = 0;
  for (let j = k; j < h.days.length; j++) if (h.usable[j][id]) n++;
  return n;
}

/**
 * Fair share of the available hours, day by day: each day's capacity is split among the courses
 * that can still use it, in proportion to weight ÷ days left (so a sooner exam gets more of
 * today), with a per-course daily cap so no course takes a whole day.
 */
function fairProfile(input: PlanInput, h: Horizon): Record<string, number[]> {
  const daily: Record<string, number[]> = Object.fromEntries(input.courses.map((c) => [c.id, h.days.map(() => 0)]));
  const total: Record<string, number> = Object.fromEntries(input.courses.map((c) => [c.id, 0]));
  h.days.forEach((day, k) => {
    let active = input.courses.filter(
      (c) => h.usable[k][c.id] && (c.maxTotal === undefined || total[c.id] < c.maxTotal),
    );
    if (!active.length || day.capacity < MIN_BLOCK) return;
    const dailyCap = active.length >= 2 ? DAILY_CAP_SHARED : DAILY_CAP_ALONE;
    const capOf = (c: PlanCourse) => Math.min(dailyCap, (c.maxTotal ?? Infinity) - total[c.id]);
    const share: Record<string, number> = {};
    let pool = day.capacity;
    // Water-fill: give proportional shares, cap, and hand the excess to the rest.
    for (let iter = 0; iter < 5 && active.length && pool > 0; iter++) {
      const score = (c: PlanCourse) => c.weight / Math.max(1, usableDaysFrom(h, k, c.id));
      const sum = active.reduce((s, c) => s + score(c), 0);
      const capped: PlanCourse[] = [];
      let given = 0;
      for (const c of active) {
        const want = (pool * score(c)) / sum;
        const room = capOf(c) - (share[c.id] ?? 0);
        const give = Math.min(want, room);
        share[c.id] = (share[c.id] ?? 0) + give;
        given += give;
        if (want >= room) capped.push(c);
      }
      pool -= given;
      active = active.filter((c) => !capped.includes(c));
    }
    for (const [id, m] of Object.entries(share)) {
      daily[id][k] = m;
      total[id] += m;
    }
  });
  return daily;
}

/** Total fair-share minutes per course from now on. */
export function fairShare(input: PlanInput, kept: StudyBlock[]): Record<string, number> {
  const daily = fairProfile(input, horizon(input, kept));
  return Object.fromEntries(Object.entries(daily).map(([id, d]) => [id, floorTo(d.reduce((a, b) => a + b, 0), 30)]));
}

interface Queue {
  courseId: string;
  deadline: number;
  sizes: number[];
}

/** Place blocks in the day's free time: exam-day courses first, then courses interleaved. */
function placeDay(day: DayInfo, queues: Queue[]): StudyBlock[] {
  const urgent = queues.filter((q) => dateOfMin(q.deadline) === day.date).sort((a, b) => a.deadline - b.deadline);
  const rest = queues.filter((q) => !urgent.includes(q)).sort((a, b) => a.deadline - b.deadline);
  const order: { courseId: string; deadline: number; minutes: number }[] = [];
  for (const group of [urgent, rest]) {
    const copies = group.map((q) => ({ ...q, sizes: [...q.sizes] }));
    while (copies.some((q) => q.sizes.length)) {
      for (const q of copies) {
        const m = q.sizes.shift();
        if (m) order.push({ courseId: q.courseId, deadline: q.deadline, minutes: m });
      }
    }
  }

  const placed: StudyBlock[] = [];
  let cursor = day.free[0]?.start ?? 0;
  for (const item of order) {
    let slot: number | null = null;
    for (const f of day.free) {
      const s = ceilTo(Math.max(f.start, cursor), GRID);
      if (s + item.minutes <= f.end && s + item.minutes <= item.deadline) {
        slot = s;
        break;
      }
    }
    if (slot === null) continue;
    const start = fromMin(slot);
    placed.push({ id: `${item.courseId}@${start}`, courseId: item.courseId, start, minutes: item.minutes, status: "planned" });
    cursor = slot + item.minutes + BREAK;
  }
  return placed;
}

/**
 * Lay each course's remaining minutes over the days before its exam, following the fair-share
 * profile (scaled up when skipped time has been added). Time a day can't hold carries forward;
 * whatever the last usable day can't hold is reported as a shortfall, never crammed.
 */
export function scheduleFuture(
  input: PlanInput,
  kept: StudyBlock[],
  remaining: Record<string, number>,
): { blocks: StudyBlock[]; shortfalls: Shortfall[] } {
  const h = horizon(input, kept);
  const R: Record<string, number> = { ...remaining };
  const blocks: StudyBlock[] = [];
  const shortfalls: Shortfall[] = [];
  const byWeight = [...input.courses].sort((a, b) => b.weight - a.weight);

  // Each course's planned minutes per day: the fair profile scaled to what's remaining.
  const profile = fairProfile(input, h);
  const target: Record<string, number[]> = {};
  for (const c of input.courses) {
    const p = profile[c.id];
    const sum = p.reduce((a, b) => a + b, 0);
    const r = R[c.id] ?? 0;
    target[c.id] =
      sum > 0
        ? p.map((x) => (x * r) / sum)
        : h.days.map((_, k) => (h.usable[k][c.id] ? r / Math.max(1, usableDaysFrom(h, 0, c.id)) : 0));
  }
  // Minutes behind the profile so far (carried into the next day).
  const carry: Record<string, number> = Object.fromEntries(input.courses.map((c) => [c.id, 0]));

  h.days.forEach((day, k) => {
    const active = byWeight.filter((c) => (R[c.id] ?? 0) >= NOISE && h.usable[k][c.id]);
    if (!active.length) return;
    const dailyCap = active.length >= 2 ? DAILY_CAP_SHARED : DAILY_CAP_ALONE;

    const isLast: Record<string, boolean> = {};
    const want: Record<string, number> = {};
    for (const c of active) {
      const n = usableDaysFrom(h, k, c.id);
      isLast[c.id] = n === 1;
      want[c.id] = isLast[c.id]
        ? blockable(Math.min(R[c.id], dailyCap), true)
        : blockable(Math.min(R[c.id], target[c.id][k] + carry[c.id]));
      want[c.id] = Math.min(want[c.id], dailyCap);
    }
    const startOfDay: Record<string, number> = Object.fromEntries(active.map((c) => [c.id, R[c.id]]));

    // Fit to today's capacity in whole blocks: last-chance courses first, then whoever is
    // furthest behind (highest pace). Courses left out today catch up on later days.
    const pace = (c: PlanCourse) => target[c.id][k] + carry[c.id];
    const order = [
      ...active.filter((c) => isLast[c.id]),
      ...active.filter((c) => !isLast[c.id]).sort((a, b) => pace(b) - pace(a) || b.weight - a.weight),
    ];
    let capLeft = day.capacity;
    const give: Record<string, number> = {};
    for (const c of order) {
      const g = floorTo(Math.min(want[c.id], capLeft), 30);
      give[c.id] = g >= MIN_BLOCK ? g : 0;
      capLeft -= give[c.id];
    }
    // If later days can't absorb everything that's left, don't leave today's time unused.
    // (Only count later days some course with time left can actually use.)
    const later = h.days
      .slice(k + 1)
      .reduce((sum, d, j) => (input.courses.some((c) => R[c.id] >= NOISE && h.usable[k + 1 + j][c.id]) ? sum + d.capacity : sum), 0);
    const leftAfterToday = () => Object.entries(R).reduce((sum, [id, r]) => sum + Math.max(0, r - (give[id] ?? 0)), 0);
    // Top up in 30-minute steps: extend a block already given, or add a new one.
    const step = (c: PlanCourse) => (give[c.id] > 0 ? 30 : MIN_BLOCK);
    while (capLeft >= 30 && leftAfterToday() > later) {
      const c = active
        .filter((c) => R[c.id] - give[c.id] >= NOISE && give[c.id] + step(c) <= dailyCap && step(c) <= capLeft)
        .sort((a, b) => (R[b.id] - give[b.id]) / usableDaysFrom(h, k, b.id) - (R[a.id] - give[a.id]) / usableDaysFrom(h, k, a.id))[0];
      if (!c) break;
      const add = Math.max(step(c), floorTo(Math.min(MAX_BLOCK, capLeft, dailyCap - give[c.id], ceilTo(R[c.id] - give[c.id], 30)), 30));
      if (add > capLeft) break;
      give[c.id] += add;
      capLeft -= add;
    }

    const placed = placeDay(
      day,
      active
        .filter((c) => give[c.id] > 0)
        .map((c) => ({ courseId: c.id, deadline: h.deadline[c.id], sizes: splitIntoBlocks(give[c.id]) })),
    );
    blocks.push(...placed);
    const placedMin: Record<string, number> = {};
    for (const b of placed) {
      R[b.courseId] -= b.minutes;
      placedMin[b.courseId] = (placedMin[b.courseId] ?? 0) + b.minutes;
    }
    for (const c of input.courses) {
      if (h.usable[k][c.id]) carry[c.id] = Math.max(0, carry[c.id] + target[c.id][k] - (placedMin[c.id] ?? 0));
    }

    for (const c of active) {
      if (isLast[c.id] && R[c.id] >= NOISE) {
        shortfalls.push({
          courseId: c.id,
          minutes: R[c.id],
          date: day.date,
          wanted: startOfDay[c.id],
          available: Math.min(day.capacity, dailyCap, placeableMinutes(day.free, h.deadline[c.id])),
        });
        R[c.id] = 0;
      }
    }
  });

  // Courses that never had a usable day left.
  for (const c of input.courses) {
    if ((R[c.id] ?? 0) >= NOISE) {
      shortfalls.push({ courseId: c.id, minutes: R[c.id], date: c.examAt.slice(0, 10), wanted: R[c.id], available: 0 });
    }
  }
  return { blocks, shortfalls };
}

/** Fresh plan: targets are a fair share of the hours from now on, sized so they fit. */
export function createPlan(input: PlanInput, signature: string, previous?: StoredPlan | null): StoredPlan {
  const ids = new Set(input.courses.map((c) => c.id));
  const kept = keptBlocks(previous?.blocks ?? [], input.now, ids);
  const accounted = accountedMinutes(kept);
  const rem = fairShare(input, kept);
  let result = scheduleFuture(input, kept, rem);
  // A fresh plan should never start out short: trim targets to what actually fits.
  for (let i = 0; i < 8 && result.shortfalls.length; i++) {
    for (const s of result.shortfalls) rem[s.courseId] = Math.max(0, rem[s.courseId] - s.minutes);
    result = scheduleFuture(input, kept, rem);
  }
  const targets: Record<string, number> = {};
  for (const c of input.courses) targets[c.id] = (accounted[c.id] ?? 0) + (rem[c.id] ?? 0);
  return {
    createdAt: fromMin(input.now),
    signature,
    targets,
    blocks: sortBlocks([...kept, ...result.blocks]),
    shortfalls: result.shortfalls,
  };
}

/** Re-plan the future with the same targets: skipped time moves into the remaining days. */
export function replan(input: PlanInput, plan: StoredPlan): StoredPlan {
  const ids = new Set(input.courses.map((c) => c.id));
  const kept = keptBlocks(plan.blocks, input.now, ids);
  const accounted = accountedMinutes(kept);
  const rem: Record<string, number> = {};
  for (const c of input.courses) rem[c.id] = Math.max(0, (plan.targets[c.id] ?? 0) - (accounted[c.id] ?? 0));
  const result = scheduleFuture(input, kept, rem);
  return { ...plan, blocks: sortBlocks([...kept, ...result.blocks]), shortfalls: result.shortfalls };
}

/** Mark a block. Done needs no re-plan; skipping (or un-marking) re-plans the future. */
export function setBlockStatus(
  input: PlanInput,
  plan: StoredPlan,
  blockId: string,
  status: StudyBlock["status"],
): StoredPlan {
  const blocks = plan.blocks.map((b) => (b.id === blockId ? { ...b, status } : b));
  const next = { ...plan, blocks };
  return status === "done" ? next : replan(input, next);
}

/** The last non-skipped block before each course's exam is review / practice-test style. */
export function reviewBlockIds(blocks: StudyBlock[]): Set<string> {
  const last = new Map<string, StudyBlock>();
  for (const b of blocks) {
    if (b.status === "skipped") continue;
    const prev = last.get(b.courseId);
    if (!prev || b.start > prev.start) last.set(b.courseId, b);
  }
  return new Set([...last.values()].map((b) => b.id));
}

const sortBlocks = (blocks: StudyBlock[]) => [...blocks].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
