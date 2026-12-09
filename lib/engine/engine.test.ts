import { describe, expect, it } from "vitest";
import { analyzeCourse, nudgesFor } from "./analyze";
import { DEFAULT_CUTOFFS, DEFAULT_GPA_SCALE } from "./defaults";
import { courseGrade, gradeRange, letterFor, lockedLetter, neededScores } from "./grade";
import { computeLeverage, rankCourses, reasonFor, scoreWithArticle } from "./priority";
import { lenientCutoffs, neededAcrossWeights, resolveCurrent } from "./scenarios";
import type { Course, GradeContext } from "./types";

const ctx = (current: number, weight: number, extra: Partial<GradeContext> = {}): GradeContext => ({
  current,
  weight,
  cutoffs: DEFAULT_CUTOFFS,
  ...extra,
});

const needOf = (c: GradeContext, letter: string) => neededScores(c).find((r) => r.letter === letter)!;

const course = (over: Partial<Course> = {}): Course => ({
  id: "c1",
  name: "Test",
  examAt: "2026-12-15T09:00",
  current: { kind: "percent", value: 85 },
  finalWeight: { kind: "known", value: 0.3 },
  creditHours: 3,
  createdAt: "",
  updatedAt: "",
  ...over,
});

describe("required cases", () => {
  it("current 85, final 30%", () => {
    const c = ctx(85, 0.3);
    expect(needOf(c, "A-").needed).toBeCloseTo(101.67, 1);
    expect(needOf(c, "A-").status).toBe("out-of-reach");
    expect(needOf(c, "B+").needed).toBeCloseTo(91.67, 1);
    expect(needOf(c, "B+").status).toBe("needed");
    expect(needOf(c, "B").needed).toBeCloseTo(78.33, 1);
    expect(needOf(c, "B-").needed).toBeCloseTo(68.33, 1);
    expect(lockedLetter(c)).toBeNull();
  });

  it("current 99, final 5%: locked at A", () => {
    const c = ctx(99, 0.05);
    const r = gradeRange(c);
    expect(r.low).toBeCloseTo(94.05, 6);
    expect(r.high).toBeCloseTo(99.05, 6);
    expect(lockedLetter(c)).toBe("A");
    expect(needOf(c, "A").status).toBe("guaranteed");
  });

  it("current 55, final 10%: locked at F, handled gently", () => {
    const c = ctx(55, 0.1);
    const r = gradeRange(c);
    expect(r.low).toBeCloseTo(49.5, 6);
    expect(r.high).toBeCloseTo(59.5, 6);
    expect(lockedLetter(c)).toBe("F");
    expect(needOf(c, "D-").status).toBe("out-of-reach");
    const reason = reasonFor(c);
    expect(reason.kind).toBe("cannot-pass");
    expect(reason.text).toMatch(/professor or an academic advisor/);
    expect(reason.text).not.toMatch(/fail/i);
  });

  it("weight 'not sure' returns a range across 20/30/40%", () => {
    const rows = neededAcrossWeights({ current: 85, cutoffs: DEFAULT_CUTOFFS }, [0.2, 0.3, 0.4]);
    const bPlus = rows.find((r) => r.letter === "B+")!;
    expect(bPlus.byWeight.map((b) => b.weight)).toEqual([0.2, 0.3, 0.4]);
    expect(bPlus.byWeight[0].needed).toBeCloseTo(95, 6);
    expect(bPlus.byWeight[1].needed).toBeCloseTo(91.67, 1);
    expect(bPlus.byWeight[2].needed).toBeCloseTo(90, 6);
    expect(bPlus.min).toBeCloseTo(90, 6);
    expect(bPlus.max).toBeCloseTo(95, 6);

    const a = analyzeCourse(course({ finalWeight: { kind: "unsure" } }), DEFAULT_GPA_SCALE);
    expect(a.weights).toEqual([0.2, 0.3, 0.4]);
    expect(a.workingWeight).toBe(0.3);
    expect(a.needed.find((r) => r.letter === "B+")!.max).toBeCloseTo(95, 6);
  });
});

describe("grade basics", () => {
  it("letterFor uses cutoffs inclusively and tolerates float noise", () => {
    expect(letterFor(93, DEFAULT_CUTOFFS)).toBe("A");
    expect(letterFor(92.99, DEFAULT_CUTOFFS)).toBe("A-");
    expect(letterFor(59.99, DEFAULT_CUTOFFS)).toBe("F");
    expect(letterFor(courseGrade(85, 0.3, 91 + 2 / 3), DEFAULT_CUTOFFS)).toBe("B+");
  });

  it("guaranteed when needed is 0 or below", () => {
    // 0.9 × 95 = 85.5 ≥ 83, so a B holds even with a 0.
    expect(needOf(ctx(95, 0.1), "B").status).toBe("guaranteed");
    expect(needOf(ctx(95, 0.1), "B+").status).toBe("needed");
  });

  it("rejects an invalid weight", () => {
    expect(() => neededScores(ctx(85, 0))).toThrow(RangeError);
  });

  it("minimum final to pass raises every needed score and prevents a lock", () => {
    const c = ctx(99, 0.05, { minFinalToPass: 50 });
    expect(needOf(c, "A").needed).toBe(50);
    expect(needOf(c, "A").status).toBe("needed");
    expect(needOf(c, "D-").needed).toBe(50);
    expect(lockedLetter(c)).toBeNull();
  });

  it("minimum final above 100 means the course can't be passed", () => {
    expect(lockedLetter(ctx(90, 0.3, { minFinalToPass: 101 }))).toBe("F");
  });
});

describe("estimated letter grades", () => {
  it("uses the band midpoint and flags it", () => {
    expect(resolveCurrent({ kind: "letter", letter: "B+" }, DEFAULT_CUTOFFS)).toEqual({
      value: 88.5,
      estimated: true,
      band: [87, 89.99],
    });
    expect(resolveCurrent({ kind: "letter", letter: "A" }, DEFAULT_CUTOFFS).value).toBe(96.5);
    expect(resolveCurrent({ kind: "letter", letter: "F" }, DEFAULT_CUTOFFS).value).toBe(50);
    expect(resolveCurrent({ kind: "percent", value: 85 }, DEFAULT_CUTOFFS).estimated).toBe(false);
  });
});

describe("lenient curve scenario", () => {
  it("lowers every cutoff by 3 and appears only while cutoffs are unconfirmed", () => {
    expect(lenientCutoffs(DEFAULT_CUTOFFS)["B+"]).toBe(84);
    expect(lenientCutoffs(DEFAULT_CUTOFFS)["D-"]).toBe(57);

    const unconfirmed = analyzeCourse(course(), DEFAULT_GPA_SCALE);
    expect(unconfirmed.cutoffsConfirmed).toBe(false);
    expect(unconfirmed.lenient!.find((r) => r.letter === "A-")!.min).toBeCloseTo(91.67, 1);

    const confirmed = analyzeCourse(course({ cutoffs: DEFAULT_CUTOFFS }), DEFAULT_GPA_SCALE);
    expect(confirmed.cutoffsConfirmed).toBe(true);
    expect(confirmed.lenient).toBeUndefined();
  });
});

describe("leverage", () => {
  it("85, 30%, 3 credits: B → B+ up, B → B- down = (0.3 + 0.3) × 3", () => {
    const l = computeLeverage(ctx(85, 0.3), 3, DEFAULT_GPA_SCALE);
    expect(l.baselineLetter).toBe("B");
    expect(l.upLetter).toBe("B+");
    expect(l.downLetter).toBe("B-");
    expect(l.upside).toBe(0.3);
    expect(l.downside).toBe(0.3);
    expect(l.leverage).toBe(1.8);
  });

  it("scales with credit hours", () => {
    expect(computeLeverage(ctx(85, 0.3), 4, DEFAULT_GPA_SCALE).leverage).toBe(2.4);
  });

  it("locked courses get 0", () => {
    const l = computeLeverage(ctx(99, 0.05), 3, DEFAULT_GPA_SCALE);
    expect(l.locked).toBe(true);
    expect(l.leverage).toBe(0);
    expect(computeLeverage(ctx(55, 0.1), 3, DEFAULT_GPA_SCALE).leverage).toBe(0);
  });

  it("caps the upside final at 100", () => {
    const l = computeLeverage(ctx(95, 0.3), 3, DEFAULT_GPA_SCALE);
    expect(l.upLetter).toBe("A");
    expect(l.upside).toBe(0);
  });
});

describe("ranking", () => {
  const item = (id: string, leverage: number, examAt: string, locked = false) => ({ id, leverage, examAt, locked });

  it("orders by leverage, then sooner exam when similar, locked last", () => {
    const ranked = rankCourses([
      item("locked", 0, "2026-12-10T09:00", true),
      item("low", 1.2, "2026-12-11T09:00"),
      item("later", 1.8, "2026-12-15T09:00"),
      item("sooner", 1.9, "2026-12-12T09:00"),
      item("zero", 0, "2026-12-20T09:00"),
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["sooner", "later", "low", "zero", "locked"]);
  });

  it("clearly higher leverage beats a sooner exam", () => {
    const ranked = rankCourses([item("soon", 1.2, "2026-12-10T09:00"), item("big", 2.4, "2026-12-18T09:00")]);
    expect(ranked[0].id).toBe("big");
  });
});

describe("reason sentence", () => {
  it("close to the next letter (the spec example)", () => {
    const r = reasonFor(ctx(85, 0.3));
    expect(r.kind).toBe("close");
    expect(r.text).toBe("You're close to a B+. A 92 on the final gets you there.");
  });

  it("still possible but a stretch", () => {
    const r = reasonFor(ctx(70, 0.2));
    expect(r.kind).toBe("possible");
    expect(r.text).toBe("A C is still possible with an 85 on the final.");
  });

  it("protect when nothing higher is reachable", () => {
    const r = reasonFor(ctx(95, 0.2));
    expect(r.kind).toBe("protect");
    expect(r.text).toBe("You're on track for an A. Scoring 85 or higher on the final keeps it.");
  });

  it("can still pass", () => {
    const r = reasonFor(ctx(50, 0.5));
    expect(r.kind).toBe("can-pass");
    expect(r.text).toBe("You can still pass this course. A 70 on the final gets you a D-.");
  });

  it("locked", () => {
    expect(reasonFor(ctx(99, 0.05)).text).toBe(
      "Your letter grade won't change based on this final. You're set for an A.",
    );
  });

  it("uses the right article before numbers", () => {
    expect(scoreWithArticle(85)).toBe("an 85");
    expect(scoreWithArticle(18)).toBe("an 18");
    expect(scoreWithArticle(92)).toBe("a 92");
    expect(scoreWithArticle(100)).toBe("a 100");
  });
});

describe("sharpen-this nudges", () => {
  const confirmed = { cutoffs: DEFAULT_CUTOFFS };

  it("nudges about weight only when the 20–40% range changes the advice", () => {
    const changes = analyzeCourse(
      course({ ...confirmed, current: { kind: "percent", value: 83.5 }, finalWeight: { kind: "unsure" } }),
      DEFAULT_GPA_SCALE,
    );
    expect(changes.nudges.map((n) => n.input)).toEqual(["weight"]);

    const stable = analyzeCourse(course({ ...confirmed, finalWeight: { kind: "unsure" } }), DEFAULT_GPA_SCALE);
    expect(stable.nudges).toEqual([]);
  });

  it("nudges about an estimated grade only when the band changes the advice", () => {
    const stable = analyzeCourse(
      course({ ...confirmed, current: { kind: "letter", letter: "B+" } }),
      DEFAULT_GPA_SCALE,
    );
    expect(stable.nudges).toEqual([]);

    const changes = analyzeCourse(
      course({
        ...confirmed,
        current: { kind: "letter", letter: "B+" },
        finalWeight: { kind: "known", value: 0.2 },
      }),
      DEFAULT_GPA_SCALE,
    );
    expect(changes.nudges.map((n) => n.input)).toEqual(["current"]);
  });

  it("nudges about cutoffs only when the lenient scenario changes the advice", () => {
    expect(analyzeCourse(course(), DEFAULT_GPA_SCALE).nudges.map((n) => n.input)).toEqual(["cutoffs"]);
    const locked = analyzeCourse(
      course({ current: { kind: "percent", value: 99 }, finalWeight: { kind: "known", value: 0.05 } }),
      DEFAULT_GPA_SCALE,
    );
    expect(locked.nudges).toEqual([]);
  });

  it("no uncertain inputs means no nudges", () => {
    expect(nudgesFor(ctx(85, 0.3), {})).toEqual([]);
  });
});
