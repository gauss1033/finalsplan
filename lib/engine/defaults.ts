import type { Cutoffs, GpaScale, Settings } from "./types";

export const DEFAULT_CUTOFFS: Cutoffs = {
  A: 93,
  "A-": 90,
  "B+": 87,
  B: 83,
  "B-": 80,
  "C+": 77,
  C: 73,
  "C-": 70,
  "D+": 67,
  D: 63,
  "D-": 60,
};

export const DEFAULT_GPA_SCALE: GpaScale = {
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  "D+": 1.3,
  D: 1.0,
  "D-": 0.7,
  F: 0,
};

/** Weights evaluated when the student isn't sure how much the final counts. */
export const UNSURE_WEIGHTS = [0.2, 0.3, 0.4] as const;
/** Single weight used for ranking when the weight is unsure (middle of the range). */
export const UNSURE_RANKING_WEIGHT = 0.3;
/** Quick-pick chips in the add form. */
export const WEIGHT_CHOICES = [0.2, 0.3, 0.4, 0.5] as const;

/** "Lenient curve" scenario: every cutoff this many points lower. */
export const LENIENT_SHIFT = 3;
/** How far above/below baseline the priority formula looks. */
export const PRIORITY_SWING = 10;
/** Leverage values within the same bucket count as "similar" and fall back to exam date. */
export const LEVERAGE_BUCKET = 0.5;
/** An F band has no natural floor; estimate F as this many points wide below D-. */
export const F_BAND_WIDTH = 20;

export const DEFAULT_CREDIT_HOURS = 3;

export const DEFAULT_SETTINGS: Settings = {
  gpaScale: DEFAULT_GPA_SCALE,
  hoursPerDay: 5,
  includeLockedInSchedule: false,
  studyStart: "09:00",
  studyEnd: "23:00",
  blockedTimes: [],
};
