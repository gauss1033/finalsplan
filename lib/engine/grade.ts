import {
  PASSING_LETTERS,
  type Cutoffs,
  type GradeContext,
  type Letter,
  type NeededScore,
  type NeededStatus,
} from "./types";

/** Tolerance for floating-point noise, e.g. 0.7*85 + 0.3*91.666… = 86.99999999. */
const EPS = 1e-9;

export function letterFor(percent: number, cutoffs: Cutoffs): Letter {
  for (const letter of PASSING_LETTERS) {
    if (percent + EPS >= cutoffs[letter]) return letter;
  }
  return "F";
}

/** Course grade = (1 − w) × current + w × final. */
export function courseGrade(current: number, weight: number, final: number): number {
  return (1 - weight) * current + weight * final;
}

/** Letter earned for a given final exam score, including any minimum-final rule. */
export function letterAtFinal(ctx: GradeContext, final: number): Letter {
  if (ctx.minFinalToPass !== undefined && final + EPS < ctx.minFinalToPass) return "F";
  return letterFor(courseGrade(ctx.current, ctx.weight, final), ctx.cutoffs);
}

export function statusFor(needed: number): NeededStatus {
  if (needed <= EPS) return "guaranteed";
  if (needed > 100 + EPS) return "out-of-reach";
  return "needed";
}

/** Final exam score needed for each passing letter, best letter first. */
export function neededScores(ctx: GradeContext): NeededScore[] {
  const { current, weight, cutoffs, minFinalToPass } = ctx;
  if (!(weight > 0 && weight <= 1)) throw new RangeError(`Final weight must be in (0, 1], got ${weight}`);
  return PASSING_LETTERS.map((letter) => {
    let needed = (cutoffs[letter] - (1 - weight) * current) / weight;
    if (minFinalToPass !== undefined) needed = Math.max(needed, minFinalToPass);
    return { letter, needed, status: statusFor(needed) };
  });
}

/** Course grade range from a 0 to a 100 on the final. */
export function gradeRange(ctx: GradeContext): { low: number; high: number } {
  return {
    low: courseGrade(ctx.current, ctx.weight, 0),
    high: courseGrade(ctx.current, ctx.weight, 100),
  };
}

/**
 * Locked in: the letter with a 0 on the final equals the letter with a 100.
 * Returns that letter, or null if the final can still change the letter.
 */
export function lockedLetter(ctx: GradeContext): Letter | null {
  const low = letterAtFinal(ctx, 0);
  const high = letterAtFinal(ctx, 100);
  return low === high ? low : null;
}

/** Shift every cutoff down (scenario only). */
export function shiftCutoffs(cutoffs: Cutoffs, by: number): Cutoffs {
  const out = { ...cutoffs };
  for (const l of PASSING_LETTERS) out[l] = cutoffs[l] - by;
  return out;
}

/** Round a needed score up to a whole number the student can aim for. */
export function aimFor(needed: number): number {
  return Math.max(0, Math.ceil(needed - 1e-6));
}
