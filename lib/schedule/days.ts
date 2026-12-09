import { addDays, at, ceilTo, dateOfMin, toMin } from "./clock";
import type { PlanInput, StudyBlock } from "./types";

/** Study must end this long before the course's own exam. */
export const END_BEFORE_EXAM = 30;
/** Time blocked around any exam: getting there before, and the exam itself after. */
export const EXAM_BEFORE = 60;
export const EXAM_LENGTH = 180;
/** No study after this time the night before an exam (protect sleep). */
export const NIGHT_BEFORE_CUTOFF = "23:00";
/** Break between consecutive blocks. */
export const BREAK = 15;
/** Blocks start on this grid (minutes). */
export const GRID = 15;

export interface Interval {
  start: number;
  end: number;
}

export interface DayInfo {
  date: string;
  /** Free intervals (epoch minutes) after removing blocked time, exams and kept blocks. */
  free: Interval[];
  /** Study minutes still plannable this day: hours/day minus time already used, limited to what fits as blocks. */
  capacity: number;
  /** True if any exam is the next day; the window ends at 23:00. */
  nightBeforeExam: boolean;
}

/** window minus busy intervals, sorted. */
export function subtract(window: Interval, busy: Interval[]): Interval[] {
  const sorted = busy
    .filter((b) => b.end > window.start && b.start < window.end)
    .sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  let cursor = window.start;
  for (const b of sorted) {
    if (b.start > cursor) out.push({ start: cursor, end: Math.min(b.start, window.end) });
    cursor = Math.max(cursor, b.end);
    if (cursor >= window.end) break;
  }
  if (cursor < window.end) out.push({ start: cursor, end: window.end });
  return out.filter((i) => i.end - i.start > 0);
}

export function freeMinutes(free: Interval[], deadline = Infinity): number {
  return free.reduce((sum, i) => sum + Math.max(0, Math.min(i.end, deadline) - i.start), 0);
}

/**
 * Study minutes that fit as real blocks (90s, then a 60) with breaks between them.
 * A free 119 minutes holds one 90-minute block, not 119 minutes of study.
 */
export function placeableMinutes(free: Interval[], deadline = Infinity): number {
  let total = 0;
  for (const f of free) {
    const len = Math.min(f.end, deadline) - ceilTo(f.start, GRID);
    if (len <= 0) continue;
    const n90 = Math.floor((len + BREAK) / (90 + BREAK));
    const rest = len - n90 * (90 + BREAK);
    total += n90 * 90 + (rest >= 60 ? 60 : 0);
  }
  return total;
}

export function buildDay(date: string, input: PlanInput, kept: StudyBlock[]): DayInfo {
  const { settings, now } = input;
  const examMins = input.exams.map((e) => toMin(e.examAt));
  const nextDate = addDays(date, 1);
  const nightBeforeExam = examMins.some((m) => dateOfMin(m) === nextDate);

  let start = at(date, settings.studyStart);
  let end = at(date, settings.studyEnd);
  if (nightBeforeExam) end = Math.min(end, at(date, NIGHT_BEFORE_CUTOFF));
  start = Math.max(start, ceilTo(now, GRID));

  const busy: Interval[] = [];
  for (const b of settings.blockedTimes) {
    if (b.date === null || b.date === date) busy.push({ start: at(date, b.start), end: at(date, b.end) });
  }
  for (const m of examMins) {
    if (dateOfMin(m) === date) busy.push({ start: m - EXAM_BEFORE, end: m + EXAM_LENGTH });
  }
  let used = 0;
  for (const b of kept) {
    if (!b.start.startsWith(date)) continue;
    const s = toMin(b.start);
    busy.push({ start: s, end: s + b.minutes + BREAK });
    if (b.status !== "skipped") used += b.minutes;
  }

  const free = end > start ? subtract({ start, end }, busy) : [];
  const capacity = Math.max(0, Math.floor(Math.min(settings.hoursPerDay * 60 - used, placeableMinutes(free)) / 30) * 30);
  return { date, free, capacity, nightBeforeExam };
}
