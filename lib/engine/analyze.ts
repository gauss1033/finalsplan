import { gradeRange, lockedLetter } from "./grade";
import { computeLeverage, reasonFor, type Leverage, type Reason } from "./priority";
import {
  cutoffsFor,
  lenientCutoffs,
  neededAcrossWeights,
  rankingWeight,
  resolveCurrent,
  weightsFor,
  type NeededRange,
  type ResolvedCurrent,
} from "./scenarios";
import type { Course, Cutoffs, GpaScale, GradeContext, Letter } from "./types";

export type NudgeInput = "weight" | "current" | "cutoffs";

export interface Nudge {
  input: NudgeInput;
  text: string;
}

export interface CourseAnalysis {
  courseId: string;
  current: ResolvedCurrent;
  weights: number[];
  weightUnsure: boolean;
  /** Weight used for ranking and the reason sentence. */
  workingWeight: number;
  cutoffs: Cutoffs;
  cutoffsConfirmed: boolean;
  /** Needed final score per letter (a range when the weight is unsure). */
  needed: NeededRange[];
  /** Same, with every cutoff 3 lower. Only present while cutoffs are unconfirmed. */
  lenient?: NeededRange[];
  /** Course grade with a 0 and a 100 on the final, at the working weight. */
  range: { low: number; high: number };
  locked: Letter | null;
  leverage: Leverage;
  reason: Reason;
  nudges: Nudge[];
}

const NUDGE_TEXT: Record<NudgeInput, string> = {
  weight: "Your exact final weight would change this. Check your syllabus.",
  current: "Your exact current grade would change this. Check your gradebook.",
  cutoffs: "Your course's real grade cutoffs would change this. Check your syllabus for the grading scale.",
};

/** What the advice boils down to: is it locked, and which letter is it about. */
function signature(ctx: GradeContext): string {
  const r = reasonFor(ctx);
  return `${lockedLetter(ctx) ?? "-"}|${r.letter}`;
}

/**
 * For each uncertain input, vary it alone across its plausible range.
 * Only nudge when the advice would actually change.
 */
export function nudgesFor(
  base: GradeContext,
  opts: {
    weightsToTry?: number[];
    currentBand?: [number, number];
    lenient?: Cutoffs;
  },
): Nudge[] {
  const baseSig = signature(base);
  const differs = (variants: GradeContext[]) => variants.some((v) => signature(v) !== baseSig);
  const out: Nudge[] = [];

  if (opts.weightsToTry && differs(opts.weightsToTry.map((weight) => ({ ...base, weight })))) {
    out.push({ input: "weight", text: NUDGE_TEXT.weight });
  }
  if (opts.currentBand && differs(opts.currentBand.map((current) => ({ ...base, current })))) {
    out.push({ input: "current", text: NUDGE_TEXT.current });
  }
  if (opts.lenient && differs([{ ...base, cutoffs: opts.lenient }])) {
    out.push({ input: "cutoffs", text: NUDGE_TEXT.cutoffs });
  }
  return out;
}

export function analyzeCourse(course: Course, gpa: GpaScale): CourseAnalysis {
  const cutoffs = cutoffsFor(course);
  const cutoffsConfirmed = course.cutoffs !== undefined;
  const current = resolveCurrent(course.current, cutoffs);
  const weights = weightsFor(course.finalWeight);
  const weightUnsure = course.finalWeight.kind === "unsure";
  const workingWeight = rankingWeight(course.finalWeight);

  const ctx: GradeContext = {
    current: current.value,
    weight: workingWeight,
    cutoffs,
    minFinalToPass: course.minFinalToPass,
  };
  const base = { current: current.value, cutoffs, minFinalToPass: course.minFinalToPass };
  const lenient = cutoffsConfirmed ? undefined : lenientCutoffs(cutoffs);

  return {
    courseId: course.id,
    current,
    weights,
    weightUnsure,
    workingWeight,
    cutoffs,
    cutoffsConfirmed,
    needed: neededAcrossWeights(base, weights),
    lenient: lenient ? neededAcrossWeights({ ...base, cutoffs: lenient }, weights) : undefined,
    range: gradeRange(ctx),
    locked: lockedLetter(ctx),
    leverage: computeLeverage(ctx, course.creditHours, gpa),
    reason: reasonFor(ctx),
    nudges: nudgesFor(ctx, {
      weightsToTry: weightUnsure ? weights : undefined,
      currentBand: current.estimated ? current.band : undefined,
      lenient,
    }),
  };
}
