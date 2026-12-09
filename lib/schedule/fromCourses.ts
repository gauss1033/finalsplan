import type { CourseAnalysis } from "../engine/analyze";
import type { Confidence, Course } from "../engine/types";
import { toMin } from "./clock";
import type { PlanCourse, PlanInput, PlanSettings } from "./types";

/** Shaky courses get more hours, solid ones fewer. */
export const CONFIDENCE_MULTIPLIER: Record<Confidence, number> = { 1: 1.3, 2: 1.15, 3: 1, 4: 0.9, 5: 0.8 };
/** Courses with zero leverage that can still move still get some time. */
export const MIN_WEIGHT = 0.6;
/** Locked courses the student opts into get at most this much. */
export const LOCKED_MAX_MINUTES = 120;

export function planCourse(course: Course, analysis: CourseAnalysis, includeLocked: boolean): PlanCourse | null {
  const mult = course.confidence ? CONFIDENCE_MULTIPLIER[course.confidence] : 1;
  if (analysis.locked !== null) {
    if (!includeLocked) return null;
    return { id: course.id, examAt: course.examAt, weight: MIN_WEIGHT * mult, maxTotal: LOCKED_MAX_MINUTES };
  }
  return { id: course.id, examAt: course.examAt, weight: Math.max(analysis.leverage.leverage, MIN_WEIGHT) * mult };
}

export function buildPlanInput(
  items: { course: Course; analysis: CourseAnalysis }[],
  settings: PlanSettings & { includeLockedInSchedule: boolean },
  now: number,
): PlanInput {
  const upcoming = items.filter((i) => toMin(i.course.examAt) > now);
  return {
    courses: upcoming
      .map((i) => planCourse(i.course, i.analysis, settings.includeLockedInSchedule))
      .filter((c): c is PlanCourse => c !== null),
    exams: upcoming.map((i) => ({ courseId: i.course.id, examAt: i.course.examAt })),
    settings: {
      hoursPerDay: settings.hoursPerDay,
      studyStart: settings.studyStart,
      studyEnd: settings.studyEnd,
      blockedTimes: settings.blockedTimes,
    },
    now,
  };
}

/** Everything that should trigger a fresh plan when it changes. */
export function planSignature(input: PlanInput): string {
  return JSON.stringify({
    c: input.courses.map((c) => [c.id, c.examAt, Math.round(c.weight * 100) / 100, c.maxTotal ?? null]),
    e: input.exams.map((e) => [e.courseId, e.examAt]),
    s: input.settings,
  });
}
