import {
  DEFAULT_CUTOFFS,
  F_BAND_WIDTH,
  LENIENT_SHIFT,
  UNSURE_RANKING_WEIGHT,
  UNSURE_WEIGHTS,
} from "./defaults";
import { neededScores, shiftCutoffs } from "./grade";
import {
  LETTERS,
  PASSING_LETTERS,
  type Course,
  type Cutoffs,
  type CurrentGrade,
  type FinalWeight,
  type GradeContext,
  type Letter,
  type NeededStatus,
  type PassingLetter,
} from "./types";

export interface ResolvedCurrent {
  value: number;
  estimated: boolean;
  /** Plausible range: [value, value] for an exact percent, the letter band for an estimate. */
  band: [number, number];
}

/** The [low, high] percent band for a letter under the given cutoffs. High is just under the next letter. */
export function letterBand(letter: Letter, cutoffs: Cutoffs): [number, number] {
  if (letter === "F") {
    const top = cutoffs["D-"];
    return [Math.max(0, top - F_BAND_WIDTH), top - 0.01];
  }
  const low = cutoffs[letter];
  const i = LETTERS.indexOf(letter);
  const high = i === 0 ? 100 : cutoffs[LETTERS[i - 1] as PassingLetter] - 0.01;
  return [low, high];
}

export function resolveCurrent(current: CurrentGrade, cutoffs: Cutoffs): ResolvedCurrent {
  if (current.kind === "percent") {
    return { value: current.value, estimated: false, band: [current.value, current.value] };
  }
  const [low, high] = letterBand(current.letter, cutoffs);
  // Midpoint of the band, using the band's exclusive top (e.g. B+ 87–90 → 88.5).
  const top = current.letter === "A" ? 100 : high + 0.01;
  return { value: (low + top) / 2, estimated: true, band: [low, high] };
}

export function weightsFor(fw: FinalWeight): number[] {
  return fw.kind === "known" ? [fw.value] : [...UNSURE_WEIGHTS];
}

export function rankingWeight(fw: FinalWeight): number {
  return fw.kind === "known" ? fw.value : UNSURE_RANKING_WEIGHT;
}

export function cutoffsFor(course: Pick<Course, "cutoffs">): Cutoffs {
  return course.cutoffs ?? DEFAULT_CUTOFFS;
}

export function lenientCutoffs(cutoffs: Cutoffs): Cutoffs {
  return shiftCutoffs(cutoffs, LENIENT_SHIFT);
}

export interface NeededRange {
  letter: PassingLetter;
  /** One entry per weight evaluated (one if the weight is known). */
  byWeight: { weight: number; needed: number; status: NeededStatus }[];
  min: number;
  max: number;
}

/** Needed scores for every passing letter across several final weights. */
export function neededAcrossWeights(
  base: Omit<GradeContext, "weight">,
  weights: number[],
): NeededRange[] {
  const perWeight = weights.map((weight) => ({ weight, rows: neededScores({ ...base, weight }) }));
  return PASSING_LETTERS.map((letter, i) => {
    const byWeight = perWeight.map(({ weight, rows }) => ({
      weight,
      needed: rows[i].needed,
      status: rows[i].status,
    }));
    const values = byWeight.map((b) => b.needed);
    return { letter, byWeight, min: Math.min(...values), max: Math.max(...values) };
  });
}
