import type { BlockedTime, StoredPlan } from "../schedule/types";

export const LETTERS = [
  "A",
  "A-",
  "B+",
  "B",
  "B-",
  "C+",
  "C",
  "C-",
  "D+",
  "D",
  "D-",
  "F",
] as const;

export type Letter = (typeof LETTERS)[number];
export type PassingLetter = Exclude<Letter, "F">;
export const PASSING_LETTERS = LETTERS.filter(
  (l): l is PassingLetter => l !== "F",
);

/** Minimum course percentage for each passing letter. Below D- is F. */
export type Cutoffs = Record<PassingLetter, number>;
export type GpaScale = Record<Letter, number>;

export type CurrentGrade =
  | { kind: "percent"; value: number }
  /** A rough estimate; the engine uses the middle of that letter's band. */
  | { kind: "letter"; letter: Letter };

export type FinalWeight =
  /** Fraction of the course grade, 0 < value <= 1 (0.3 = 30%). */
  | { kind: "known"; value: number }
  | { kind: "unsure" };

export type Confidence = 1 | 2 | 3 | 4 | 5;

export interface Course {
  id: string;
  name: string;
  /** Local date-time, "YYYY-MM-DDTHH:mm" (no timezone: it's the wall-clock time of the exam). */
  examAt: string;
  current: CurrentGrade;
  finalWeight: FinalWeight;
  creditHours: number;
  /** Undefined = the default scale, not yet confirmed by the student. */
  cutoffs?: Cutoffs;
  /** Some courses require a minimum score on the final to pass at all. */
  minFinalToPass?: number;
  location?: string;
  allowedMaterials?: string[];
  confidence?: Confidence;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  gpaScale: GpaScale;
  /** Study hours available per day. */
  hoursPerDay: number;
  /** Give locked courses a small review allocation. */
  includeLockedInSchedule: boolean;
  /** "HH:mm" earliest and latest study time each day. */
  studyStart: string;
  studyEnd: string;
  blockedTimes: BlockedTime[];
}

export interface AppData {
  version: 1;
  courses: Course[];
  settings: Settings;
  /** The current study plan (Phase 2). */
  schedule?: StoredPlan;
}

/** Everything the grade math needs for one scenario. */
export interface GradeContext {
  /** Current grade, 0–100, covering everything except the final. */
  current: number;
  /** Final exam weight, 0 < weight <= 1. */
  weight: number;
  cutoffs: Cutoffs;
  minFinalToPass?: number;
}

export type NeededStatus = "guaranteed" | "needed" | "out-of-reach";

export interface NeededScore {
  letter: PassingLetter;
  /** Final exam score needed. Can be <= 0 (guaranteed) or > 100 (out of reach). */
  needed: number;
  status: NeededStatus;
}
