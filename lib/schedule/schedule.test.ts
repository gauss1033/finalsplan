import { describe, expect, it } from "vitest";
import { analyzeCourse } from "../engine/analyze";
import { DEFAULT_GPA_SCALE } from "../engine/defaults";
import type { Course } from "../engine/types";
import { at, dateOfMin, toMin } from "./clock";
import { findCrunches } from "./crunch";
import { EXAM_BEFORE, EXAM_LENGTH } from "./days";
import { fold, buildIcs } from "./ics";
import { LOCKED_MAX_MINUTES, planCourse } from "./fromCourses";
import { createPlan, replan, reviewBlockIds, scheduleFuture, setBlockStatus, splitIntoBlocks } from "./planner";
import type { PlanInput, PlanSettings, StoredPlan, StudyBlock } from "./types";

const SETTINGS: PlanSettings = { hoursPerDay: 5, studyStart: "09:00", studyEnd: "23:00", blockedTimes: [] };

const courses = [
  { id: "orgo", examAt: "2026-12-15T09:00", weight: 1.8 },
  { id: "psych", examAt: "2026-12-14T13:00", weight: 0.9 },
  { id: "micro", examAt: "2026-12-16T10:30", weight: 2.1 },
];

function input(over: Partial<PlanInput> = {}, settings: Partial<PlanSettings> = {}): PlanInput {
  const cs = over.courses ?? courses;
  return {
    courses: cs,
    exams: over.exams ?? cs.map((c) => ({ courseId: c.id, examAt: c.examAt })),
    settings: { ...SETTINGS, ...settings },
    now: over.now ?? toMin("2026-12-09T08:00"),
  };
}

const live = (p: StoredPlan) => p.blocks.filter((b) => b.status !== "skipped");
const end = (b: StudyBlock) => toMin(b.start) + b.minutes;
const minutesFor = (blocks: StudyBlock[], id: string) =>
  blocks.filter((b) => b.courseId === id).reduce((s, b) => s + b.minutes, 0);
const byDay = (blocks: StudyBlock[]) => {
  const m = new Map<string, StudyBlock[]>();
  for (const b of blocks) m.set(b.start.slice(0, 10), [...(m.get(b.start.slice(0, 10)) ?? []), b]);
  return m;
};

describe("splitIntoBlocks", () => {
  it("makes 60–90 minute blocks", () => {
    expect(splitIntoBlocks(60)).toEqual([60]);
    expect(splitIntoBlocks(90)).toEqual([90]);
    expect(splitIntoBlocks(120)).toEqual([60, 60]);
    expect(splitIntoBlocks(150)).toEqual([90, 60]);
    expect(splitIntoBlocks(180)).toEqual([90, 90]);
    expect(splitIntoBlocks(210)).toEqual([90, 60, 60]);
    expect(splitIntoBlocks(240)).toEqual([90, 90, 60]);
    expect(splitIntoBlocks(30)).toEqual([]);
  });
});

describe("fresh plan", () => {
  const inp = input();
  const plan = createPlan(inp, "sig");
  const blocks = live(plan);

  it("schedules something for every course and starts out with no cuts", () => {
    for (const c of courses) expect(minutesFor(blocks, c.id)).toBeGreaterThan(0);
    expect(plan.shortfalls).toEqual([]);
    for (const c of courses) expect(minutesFor(blocks, c.id)).toBe(plan.targets[c.id]);
  });

  it("uses only 60–90 minute blocks, never before now", () => {
    for (const b of blocks) {
      expect(b.minutes).toBeGreaterThanOrEqual(60);
      expect(b.minutes).toBeLessThanOrEqual(90);
      expect(toMin(b.start)).toBeGreaterThanOrEqual(inp.now);
    }
  });

  it("ends each course's study before its exam, and never overlaps any exam", () => {
    for (const b of blocks) {
      const own = courses.find((c) => c.id === b.courseId)!;
      expect(end(b)).toBeLessThanOrEqual(toMin(own.examAt) - 30);
      for (const c of courses) {
        const e = toMin(c.examAt);
        const overlaps = toMin(b.start) < e + EXAM_LENGTH && end(b) > e - EXAM_BEFORE;
        expect(overlaps).toBe(false);
      }
    }
  });

  it("never overlaps itself and keeps a break between blocks", () => {
    const sorted = [...blocks].sort((a, b) => toMin(a.start) - toMin(b.start));
    for (let i = 1; i < sorted.length; i++) expect(toMin(sorted[i].start)).toBeGreaterThanOrEqual(end(sorted[i - 1]) + 15);
  });

  it("stays within the hours per day", () => {
    for (const [, day] of byDay(blocks)) expect(day.reduce((s, b) => s + b.minutes, 0)).toBeLessThanOrEqual(5 * 60);
  });

  it("spreads each course across several days", () => {
    for (const c of courses) {
      const days = new Set(blocks.filter((b) => b.courseId === c.id).map((b) => b.start.slice(0, 10)));
      expect(days.size).toBeGreaterThanOrEqual(3);
    }
  });

  it("mixes courses within a day and caps any one course per shared day", () => {
    let mixedDays = 0;
    for (const [, day] of byDay(blocks)) {
      const ids = new Set(day.map((b) => b.courseId));
      if (ids.size >= 2) {
        mixedDays++;
        for (const id of ids) expect(minutesFor(day, id)).toBeLessThanOrEqual(180);
      }
    }
    expect(mixedDays).toBeGreaterThanOrEqual(3);
  });

  it("puts no block after 11pm the night before an exam, even if the study window runs later", () => {
    // Busy until 10pm every day, so the only study time is late evening.
    const late = live(
      createPlan(
        input({}, { studyEnd: "23:59", blockedTimes: [{ id: "day", date: null, start: "09:00", end: "22:00" }] }),
        "sig",
      ),
    );
    expect(late.length).toBeGreaterThan(0);
    const examDates = new Set(courses.map((c) => c.examAt.slice(0, 10)));
    for (const b of late) {
      const d = b.start.slice(0, 10);
      const next = dateOfMin(toMin(`${d}T12:00`) + 24 * 60);
      if (examDates.has(next)) expect(end(b)).toBeLessThanOrEqual(at(d, "23:00"));
    }
    // ...and it does use the later window on other nights
    expect(late.some((b) => end(b) > at(b.start.slice(0, 10), "23:00"))).toBe(true);
  });

  it("uses every usable evening when time is tight instead of collapsing", () => {
    const tight = createPlan(
      input({}, { studyEnd: "23:59", blockedTimes: [{ id: "day", date: null, start: "09:00", end: "22:00" }] }),
      "sig",
    );
    const days = new Set(live(tight).map((b) => b.start.slice(0, 10)));
    // Dec 9–15 each have one evening slot before the last exam (the 16th's slot is after it).
    expect(days.size).toBe(7);
    expect(tight.shortfalls).toEqual([]);
    for (const c of courses) expect(minutesFor(live(tight), c.id)).toBeGreaterThanOrEqual(90);
  });

  it("marks the last block before each exam as review", () => {
    const ids = reviewBlockIds(blocks);
    expect(ids.size).toBe(courses.length);
    for (const c of courses) {
      const mine = blocks.filter((b) => b.courseId === c.id);
      expect(ids.has(mine[mine.length - 1].id)).toBe(true);
    }
  });

  it("respects blocked times", () => {
    const blocked = live(
      createPlan(input({}, { blockedTimes: [{ id: "b", date: null, start: "12:00", end: "17:00" }] }), "sig"),
    );
    for (const b of blocked) {
      const d = b.start.slice(0, 10);
      expect(toMin(b.start) < at(d, "17:00") && end(b) > at(d, "12:00")).toBe(false);
    }
  });

  it("is deterministic", () => {
    expect(createPlan(inp, "sig").blocks).toEqual(plan.blocks);
  });
});

describe("done / skip and re-planning", () => {
  const inp = input();
  const plan = createPlan(inp, "sig");
  const first = plan.blocks.find((b) => b.courseId === "orgo")!;

  it("done keeps everything else in place", () => {
    const next = setBlockStatus(inp, plan, first.id, "done");
    expect(next.blocks.find((b) => b.id === first.id)!.status).toBe("done");
    expect(next.blocks.filter((b) => b.id !== first.id)).toEqual(plan.blocks.filter((b) => b.id !== first.id));
  });

  it("skipped minutes move into the remaining days, or show up as a cut, never vanish", () => {
    const next = setBlockStatus(inp, plan, first.id, "skipped");
    const scheduled = minutesFor(live(next), "orgo");
    const cut = next.shortfalls.filter((s) => s.courseId === "orgo").reduce((s, x) => s + x.minutes, 0);
    expect(scheduled + cut).toBe(plan.targets.orgo);
    // The skipped slot isn't simply refilled with the same block.
    expect(next.blocks.filter((b) => b.start === first.start && b.status === "planned")).toEqual([]);
  });

  it("with spare hours, skipped time fits into later days with no cut", () => {
    const roomy = input({}, { hoursPerDay: 12 });
    const p = createPlan(roomy, "sig");
    const b = p.blocks.find((x) => x.courseId === "micro")!;
    const next = setBlockStatus(roomy, p, b.id, "skipped");
    expect(next.shortfalls).toEqual([]);
    expect(minutesFor(live(next), "micro")).toBe(p.targets.micro);
  });

  it("keeps past and marked blocks when re-planning later", () => {
    const later = { ...inp, now: toMin("2026-12-11T12:00") };
    const marked = setBlockStatus(inp, plan, first.id, "done");
    const next = replan(later, marked);
    for (const b of marked.blocks.filter((x) => toMin(x.start) < later.now)) {
      expect(next.blocks.find((x) => x.id === b.id)).toEqual(b);
    }
  });
});

describe("overload", () => {
  it("says plainly what gets cut instead of cramming", () => {
    const now = toMin("2026-12-09T08:00");
    const inp = input({ now, courses: [{ id: "a", examAt: "2026-12-10T09:00", weight: 1 }] });
    const { blocks, shortfalls } = scheduleFuture(inp, [], { a: 900 });
    const placed = blocks.reduce((s, b) => s + b.minutes, 0);
    expect(placed).toBeLessThanOrEqual(5 * 60);
    expect(shortfalls).toHaveLength(1);
    expect(shortfalls[0]).toMatchObject({ courseId: "a", date: "2026-12-09", minutes: 900 - placed });
    expect(shortfalls[0].wanted).toBe(900);
    expect(shortfalls[0].available).toBe(placed);
  });
});

describe("locked courses", () => {
  const course = (over: Partial<Course>): Course => ({
    id: "c",
    name: "C",
    examAt: "2026-12-15T09:00",
    current: { kind: "percent", value: 99 },
    finalWeight: { kind: "known", value: 0.05 },
    creditHours: 3,
    createdAt: "",
    updatedAt: "",
    ...over,
  });

  it("get no time unless the student opts in, then only a little", () => {
    const c = course({});
    const a = analyzeCourse(c, DEFAULT_GPA_SCALE);
    expect(planCourse(c, a, false)).toBeNull();
    expect(planCourse(c, a, true)!.maxTotal).toBe(LOCKED_MAX_MINUTES);
  });

  it("confidence scales the weight", () => {
    const c = course({ current: { kind: "percent", value: 85 }, finalWeight: { kind: "known", value: 0.3 } });
    const a = analyzeCourse(c, DEFAULT_GPA_SCALE);
    expect(planCourse({ ...c, confidence: 1 }, a, false)!.weight).toBeCloseTo(1.8 * 1.3);
    expect(planCourse({ ...c, confidence: 5 }, a, false)!.weight).toBeCloseTo(1.8 * 0.8);
  });

  it("an opted-in locked course stays within its small cap", () => {
    const inp = input({
      courses: [...courses, { id: "art", examAt: "2026-12-11T14:00", weight: 0.6, maxTotal: LOCKED_MAX_MINUTES }],
    });
    const plan = createPlan(inp, "sig");
    expect(minutesFor(live(plan), "art")).toBeLessThanOrEqual(LOCKED_MAX_MINUTES);
  });
});

describe("crunch warnings", () => {
  const e = (courseId: string, examAt: string) => ({ courseId, examAt });

  it("flags 3 exams within 24 hours", () => {
    const c = findCrunches([e("a", "2026-12-14T09:00"), e("b", "2026-12-14T14:00"), e("c", "2026-12-15T08:00")]);
    expect(c).toHaveLength(1);
    expect(c[0].courseIds).toEqual(["a", "b", "c"]);
  });

  it("does not flag 3 exams spread over more than 24 hours", () => {
    expect(findCrunches([e("a", "2026-12-14T09:00"), e("b", "2026-12-14T14:00"), e("c", "2026-12-15T09:00")])).toEqual([]);
  });

  it("merges a longer run into one warning", () => {
    const c = findCrunches([
      e("a", "2026-12-14T09:00"),
      e("b", "2026-12-14T13:00"),
      e("c", "2026-12-14T18:00"),
      e("d", "2026-12-15T08:00"),
    ]);
    expect(c).toHaveLength(1);
    expect(c[0].courseIds).toEqual(["a", "b", "c", "d"]);
  });
});

describe(".ics export", () => {
  const blocks: StudyBlock[] = [
    { id: "orgo@2026-12-10T09:00", courseId: "orgo", start: "2026-12-10T09:00", minutes: 90, status: "planned" },
    { id: "orgo@2026-12-11T09:00", courseId: "orgo", start: "2026-12-11T09:00", minutes: 60, status: "skipped" },
    { id: "orgo@2026-12-12T09:00", courseId: "orgo", start: "2026-12-12T09:00", minutes: 60, status: "done" },
  ];
  const ics = buildIcs(
    [{ id: "orgo", name: "Orgo, Section 2", examAt: "2026-12-15T09:00", location: "Hall 101; Room B" }],
    blocks,
    new Set(["orgo@2026-12-12T09:00"]),
    new Date(Date.UTC(2026, 11, 9, 12, 0, 0)),
  );

  it("has the exam and every non-skipped block", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain("DTSTART:20261215T090000");
    expect(ics).toContain("DTEND:20261215T120000");
    expect(ics).toContain("DTSTART:20261210T090000");
    expect(ics).toContain("DTEND:20261210T103000");
    expect(ics).not.toContain("20261211T090000");
    expect(ics).toContain("DTSTAMP:20261209T120000Z");
  });

  it("escapes text and labels the review block", () => {
    expect(ics).toContain("SUMMARY:Final: Orgo\\, Section 2");
    expect(ics).toContain("LOCATION:Hall 101\\; Room B");
    expect(ics).toContain("SUMMARY:Review & practice test: Orgo\\, Section 2");
  });

  it("uses CRLF and folds long lines", () => {
    expect(ics.split("\r\n").every((l) => !l.includes("\n"))).toBe(true);
    const long = fold(`DESCRIPTION:${"x".repeat(200)}`);
    for (const line of long.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});
