import { LEVERAGE_BUCKET, PRIORITY_SWING } from "./defaults";
import { aimFor, letterAtFinal, lockedLetter, neededScores } from "./grade";
import { LETTERS, type GpaScale, type GradeContext, type Letter } from "./types";

export interface Leverage {
  /** Letter if the final score equals the current grade (the baseline). */
  baselineLetter: Letter;
  upLetter: Letter;
  downLetter: Letter;
  /** GPA points gained if the final is 10 above baseline. */
  upside: number;
  /** GPA points lost if the final is 10 below baseline. */
  downside: number;
  /** (upside + downside) × credit hours; 0 when locked. */
  leverage: number;
  locked: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * How much an extra hour of studying is worth for this course.
 * Baseline final = current grade; look 10 points either way.
 */
export function computeLeverage(ctx: GradeContext, creditHours: number, gpa: GpaScale): Leverage {
  const base = ctx.current;
  const baselineLetter = letterAtFinal(ctx, base);
  const upLetter = letterAtFinal(ctx, Math.min(100, base + PRIORITY_SWING));
  const downLetter = letterAtFinal(ctx, Math.max(0, base - PRIORITY_SWING));
  const locked = lockedLetter(ctx) !== null;
  const upside = round2(gpa[upLetter] - gpa[baselineLetter]);
  const downside = round2(gpa[baselineLetter] - gpa[downLetter]);
  const leverage = locked ? 0 : round2((upside + downside) * creditHours);
  return { baselineLetter, upLetter, downLetter, upside, downside, leverage, locked };
}

export interface RankInput {
  leverage: number;
  locked: boolean;
  /** "YYYY-MM-DDTHH:mm" local time; sorts lexically. */
  examAt: string;
}

export function leverageBucket(leverage: number): number {
  return Math.round(leverage / LEVERAGE_BUCKET) * LEVERAGE_BUCKET;
}

/**
 * Unlocked before locked, then higher leverage (bucketed to the nearest 0.5),
 * then the sooner exam.
 */
export function rankCourses<T extends RankInput>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.locked !== b.locked) return a.locked ? 1 : -1;
    const byBucket = leverageBucket(b.leverage) - leverageBucket(a.leverage);
    if (byBucket !== 0) return byBucket;
    return a.examAt < b.examAt ? -1 : a.examAt > b.examAt ? 1 : 0;
  });
}

export type ReasonKind = "close" | "possible" | "can-pass" | "protect" | "locked" | "cannot-pass";

export interface Reason {
  kind: ReasonKind;
  /** The letter the sentence is about (the target, or the locked letter). */
  letter: Letter;
  /** The whole-number final score the sentence mentions, if any. */
  score?: number;
  text: string;
}

/** "a 92", "an 85", "an 18", "a 100". */
export function scoreWithArticle(score: number): string {
  const an = score === 8 || score === 11 || score === 18 || (score >= 80 && score <= 89);
  return `${an ? "an" : "a"} ${score}`;
}

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

export function withArticle(letter: Letter): string {
  return `${letter.startsWith("A") || letter === "F" ? "an" : "a"} ${letter}`;
}

/** One plain-language sentence explaining what this final means for the course. */
export function reasonFor(ctx: GradeContext): Reason {
  const lock = lockedLetter(ctx);
  if (lock === "F") {
    return {
      kind: "cannot-pass",
      letter: "F",
      text:
        "With these numbers, even a 100 on the final wouldn't bring this course to passing. " +
        "That's a hard spot, and you don't have to sort it out alone: your professor or an academic advisor can walk you through your options.",
    };
  }
  if (lock) {
    return {
      kind: "locked",
      letter: lock,
      text: `Your letter grade won't change based on this final. You're set for ${withArticle(lock)}.`,
    };
  }

  const rows = neededScores(ctx);
  const neededOf = (l: Letter) => rows.find((r) => r.letter === l)!;
  const baselineLetter = letterAtFinal(ctx, ctx.current);
  const idx = LETTERS.indexOf(baselineLetter);
  const nextUp = idx > 0 ? LETTERS[idx - 1] : null;

  if (nextUp && neededOf(nextUp).status !== "out-of-reach") {
    const score = aimFor(neededOf(nextUp).needed);
    if (baselineLetter === "F") {
      return {
        kind: "can-pass",
        letter: nextUp,
        score,
        text: `You can still pass this course. ${capitalize(scoreWithArticle(score))} on the final gets you ${withArticle(nextUp)}.`,
      };
    }
    if (score - ctx.current <= PRIORITY_SWING) {
      return {
        kind: "close",
        letter: nextUp,
        score,
        text: `You're close to ${withArticle(nextUp)}. ${capitalize(scoreWithArticle(score))} on the final gets you there.`,
      };
    }
    return {
      kind: "possible",
      letter: nextUp,
      score,
      text: `${capitalize(withArticle(nextUp))} is still possible with ${scoreWithArticle(score)} on the final.`,
    };
  }

  const score = aimFor(neededOf(baselineLetter).needed);
  return {
    kind: "protect",
    letter: baselineLetter,
    score,
    text: `You're on track for ${withArticle(baselineLetter)}. Scoring ${score} or higher on the final keeps it.`,
  };
}
