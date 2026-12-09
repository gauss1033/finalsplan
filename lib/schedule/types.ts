/** A recurring or one-off time the student can't study (class, shift, practice). */
export interface BlockedTime {
  id: string;
  /** "YYYY-MM-DD" for one day, or null for every day. */
  date: string | null;
  /** "HH:mm" */
  start: string;
  /** "HH:mm" */
  end: string;
  label?: string;
}

export type BlockStatus = "planned" | "done" | "skipped";

export interface StudyBlock {
  id: string;
  courseId: string;
  /** Local "YYYY-MM-DDTHH:mm". */
  start: string;
  minutes: number;
  status: BlockStatus;
}

export interface Shortfall {
  courseId: string;
  /** Study minutes that don't fit before this course's exam. */
  minutes: number;
  /** The last day the course could use; where the cut happens. */
  date: string;
  /** What the course still needed on its last day, and the room that day had for it before the exam. */
  wanted: number;
  available: number;
}

export interface StoredPlan {
  /** When targets were last computed (local time). */
  createdAt: string;
  /** Inputs the plan was built from; a change triggers a fresh plan. */
  signature: string;
  /** Total study minutes per course, including blocks already done. */
  targets: Record<string, number>;
  blocks: StudyBlock[];
  shortfalls: Shortfall[];
}

/** A course the planner may schedule. */
export interface PlanCourse {
  id: string;
  examAt: string;
  /** Relative priority (leverage × confidence). */
  weight: number;
  /** Cap on total minutes (used for locked courses the student opted in). */
  maxTotal?: number;
}

export interface PlanSettings {
  hoursPerDay: number;
  /** "HH:mm" earliest study time each day. */
  studyStart: string;
  /** "HH:mm" latest study time each day (same day). */
  studyEnd: string;
  blockedTimes: BlockedTime[];
}

export interface PlanInput {
  /** Courses that get study time. */
  courses: PlanCourse[];
  /** Every upcoming exam (including locked courses): they occupy time and protect the night before. */
  exams: { courseId: string; examAt: string }[];
  settings: PlanSettings;
  /** Current time in epoch minutes. */
  now: number;
}
