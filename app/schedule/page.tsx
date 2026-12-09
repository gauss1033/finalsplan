"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { AppHeader } from "@/components/AppHeader";
import { TimeSettings } from "@/components/schedule/TimeSettings";
import { Card } from "@/components/ui";
import { analyzeCourse } from "@/lib/engine/analyze";
import type { Course } from "@/lib/engine/types";
import { addDays, dateOfMin, fromMin, toMin } from "@/lib/schedule/clock";
import { findCrunches } from "@/lib/schedule/crunch";
import { dayLabel, formatHours, formatTimeOf, shortDate } from "@/lib/schedule/format";
import { buildPlanInput, planSignature } from "@/lib/schedule/fromCourses";
import { buildIcs } from "@/lib/schedule/ics";
import { createPlan, reviewBlockIds, setBlockStatus } from "@/lib/schedule/planner";
import type { BlockStatus, StoredPlan, StudyBlock } from "@/lib/schedule/types";
import { setPlan, useAppData } from "@/lib/storage";
import { useNow } from "@/lib/useNow";

const DOTS = ["#3b82f6", "#e07a5f", "#8b5cf6", "#d4a017", "#14b8a6", "#ec4899", "#64748b"];
const nowMin = () => Math.floor(Date.now() / 60_000);

export default function SchedulePage() {
  const data = useAppData();
  const now = useNow();

  const items = useMemo(
    () => (data ? data.courses.map((course) => ({ course, analysis: analyzeCourse(course, data.settings.gpaScale) })) : []),
    [data],
  );
  const minute = now === null ? null : Math.floor(now / 60_000);
  const input = useMemo(
    () => (data && minute !== null ? buildPlanInput(items, data.settings, minute) : null),
    [items, data, minute],
  );
  const signature = input ? planSignature(input) : null;
  const plan = data?.schedule;

  // Build a fresh plan the first time, and whenever courses or time settings change.
  useEffect(() => {
    if (!input || !signature || !data) return;
    if (plan && plan.signature === signature) return;
    if (input.courses.length === 0 && !plan) return;
    setPlan(createPlan({ ...input, now: nowMin() }, signature, plan));
  }, [input, signature, plan, data]);

  if (!data || now === null || !input) return <AppHeader />;

  const courseById = new Map(data.courses.map((c) => [c.id, c]));
  const color = new Map(data.courses.map((c, i) => [c.id, DOTS[i % DOTS.length]]));
  const upcoming = data.courses.filter((c) => toMin(c.examAt) > (minute ?? 0));
  const hasLocked = items.some((i) => i.analysis.locked !== null && toMin(i.course.examAt) > (minute ?? 0));

  if (upcoming.length === 0) {
    return (
      <main>
        <AppHeader />
        <Card>
          <p className="text-[15px]">No upcoming finals yet.</p>
          <Link href="/" className="mt-2 inline-block text-sm font-medium text-accent">
            Add a final →
          </Link>
        </Card>
      </main>
    );
  }

  const mark = (id: string, status: BlockStatus) => {
    if (!plan) return;
    setPlan(setBlockStatus({ ...input, now: nowMin() }, plan, id, status));
  };

  return (
    <main className="space-y-5">
      <AppHeader />
      <Card>
        <details open={!plan || plan.blocks.length === 0}>
          <summary className="cursor-pointer select-none font-semibold">
            Your time · <span className="font-normal text-muted">{formatHours(data.settings.hoursPerDay * 60)} a day</span>
          </summary>
          <div className="mt-4">
            <TimeSettings settings={data.settings} hasLocked={hasLocked} />
          </div>
        </details>
      </Card>

      <Crunches courses={upcoming} />

      {input.courses.length === 0 ? (
        <Card className="bg-locked">
          <p className="text-[15px] text-locked-ink">
            Every course is locked in, so no study time is planned. If you&apos;d still like some review, turn on
            review time for locked-in courses above.
          </p>
        </Card>
      ) : plan ? (
        <PlanView plan={plan} now={minute ?? 0} courseById={courseById} color={color} onMark={mark} />
      ) : null}
    </main>
  );
}

function Crunches({ courses }: { courses: Course[] }) {
  const crunches = findCrunches(courses.map((c) => ({ courseId: c.id, examAt: c.examAt })));
  if (!crunches.length) return null;
  const names = new Map(courses.map((c) => [c.id, c.name]));
  return (
    <>
      {crunches.map((c) => (
        <div key={c.start} className="rounded-2xl bg-nudge p-4 text-sm text-nudge-ink">
          <p className="font-semibold">
            {c.courseIds.length} exams within 24 hours: {c.courseIds.map((id) => names.get(id)).join(", ")}
          </p>
          <p className="mt-1">
            Many schools let you reschedule when you have 3 exams in 24 hours. Check your registrar&apos;s policy.
          </p>
        </div>
      ))}
    </>
  );
}

function PlanView({
  plan,
  now,
  courseById,
  color,
  onMark,
}: {
  plan: StoredPlan;
  now: number;
  courseById: Map<string, Course>;
  color: Map<string, string>;
  onMark: (id: string, status: BlockStatus) => void;
}) {
  const blocks = plan.blocks.filter((b) => courseById.has(b.courseId));
  const review = reviewBlockIds(blocks);
  const today = dateOfMin(now);
  const end = (b: StudyBlock) => toMin(b.start) + b.minutes;

  // Unmarked blocks that already ended (recently): ask, don't assume.
  const pending = blocks.filter((b) => b.status === "planned" && end(b) <= now && toMin(b.start) >= now - 3 * 24 * 60);
  const pendingIds = new Set(pending.map((b) => b.id));

  const upcomingExams = [...courseById.values()].filter((c) => toMin(c.examAt) > now);
  const lastDate = upcomingExams.reduce((m, c) => (c.examAt.slice(0, 10) > m ? c.examAt.slice(0, 10) : m), today);
  const dates: string[] = [];
  for (let d = today; d <= lastDate; d = addDays(d, 1)) dates.push(d);

  const totals = new Map<string, { planned: number; done: number }>();
  for (const b of blocks) {
    if (b.status === "skipped") continue;
    const t = totals.get(b.courseId) ?? { planned: 0, done: 0 };
    t.planned += b.minutes;
    if (b.status === "done") t.done += b.minutes;
    totals.set(b.courseId, t);
  }

  const download = () => {
    const ics = buildIcs(
      upcomingExams.map((c) => ({ id: c.id, name: c.name, examAt: c.examAt, location: c.location, allowedMaterials: c.allowedMaterials })),
      blocks.filter((b) => end(b) > now),
      review,
      new Date(),
    );
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "clutch-finals.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      {plan.shortfalls.length > 0 && (
        <div className="rounded-2xl bg-nudge p-4 text-sm text-nudge-ink">
          <p className="font-semibold">Not everything fits, so here&apos;s what got trimmed</p>
          <ul className="mt-2 space-y-1.5">
            {plan.shortfalls.map((s) => (
              <li key={`${s.courseId}-${s.date}`}>
                <strong>{courseById.get(s.courseId)?.name}</strong>: {formatHours(s.minutes)} won&apos;t fit before its exam.{" "}
                {s.available > 0
                  ? `${dayLabel(s.date, today)} is its last study day, with room for ${formatHours(s.available)} of the ${formatHours(s.wanted)} it still needed.`
                  : "There's no study time left before it."}
              </li>
            ))}
          </ul>
          <p className="mt-2">You can add hours per day or free up a busy time above, or keep the plan as it is.</p>
        </div>
      )}

      {pending.length > 0 && (
        <Card>
          <h2 className="font-semibold">Did you get to these?</h2>
          <p className="mb-2 text-sm text-muted">Mark them so the plan stays honest. Skipped time moves to later days.</p>
          <ul className="divide-y divide-line">
            {pending.map((b) => (
              <BlockRow key={b.id} block={b} course={courseById.get(b.courseId)!} color={color.get(b.courseId)!} review={review.has(b.id)} showDate now={now} onMark={onMark} />
            ))}
          </ul>
        </Card>
      )}

      <section aria-labelledby="hours-by-course">
        <h2 id="hours-by-course" className="mb-2 text-sm font-semibold text-muted">
          Study hours by course
        </h2>
        <Card className="space-y-2">
          {[...totals.entries()]
            .sort((a, b) => b[1].planned - a[1].planned)
            .map(([id, t]) => (
              <div key={id} className="flex items-center gap-2 text-sm">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: color.get(id) }} />
                <span className="flex-1 truncate">{courseById.get(id)?.name}</span>
                <span className="tabular-nums text-muted">
                  {t.done > 0 && `${formatHours(t.done)} done · `}
                  {formatHours(t.planned)}
                </span>
              </div>
            ))}
          <p className="pt-1 text-xs text-muted">
            Split by priority (higher leverage and sooner exams get more), adjusted for confidence.
          </p>
        </Card>
      </section>

      <div className="space-y-4">
        {dates.map((date) => {
          const dayBlocks = blocks.filter((b) => b.start.startsWith(date) && !pendingIds.has(b.id));
          const exams = upcomingExams.filter((c) => c.examAt.startsWith(date)).sort((a, b) => (a.examAt < b.examAt ? -1 : 1));
          const examTomorrow = upcomingExams.some((c) => c.examAt.startsWith(addDays(date, 1)));
          const studyMin = dayBlocks.filter((b) => b.status !== "skipped").reduce((s, b) => s + b.minutes, 0);
          if (!dayBlocks.length && !exams.length) return null;
          return (
            <section key={date} aria-label={`${dayLabel(date, today)} ${shortDate(date)}`}>
              <div className="mb-1.5 flex items-baseline justify-between">
                <h2 className="font-semibold">
                  {dayLabel(date, today)} <span className="font-normal text-muted">{shortDate(date)}</span>
                </h2>
                {studyMin > 0 && <span className="text-xs text-muted">{formatHours(studyMin)} study</span>}
              </div>
              <Card className="p-0">
                <ul className="divide-y divide-line">
                  {merge(dayBlocks, exams).map((item) =>
                    "examAt" in item ? (
                      <li key={`exam-${item.id}`} className="flex items-center gap-3 bg-accent-soft px-4 py-3">
                        <span className="w-16 shrink-0 text-sm font-semibold tabular-nums">{formatTimeOf(item.examAt)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">Final: {item.name}</span>
                          {item.location && <span className="block text-xs text-muted">{item.location}</span>}
                        </span>
                      </li>
                    ) : (
                      <BlockRow key={item.id} block={item} course={courseById.get(item.courseId)!} color={color.get(item.courseId)!} review={review.has(item.id)} now={now} onMark={onMark} />
                    ),
                  )}
                </ul>
              </Card>
              {examTomorrow && (
                <p className="mt-1.5 text-xs text-muted">Exam tomorrow: wrap up by 11pm and get some sleep.</p>
              )}
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={download} className="h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink">
          Add to my calendar (.ics)
        </button>
      </div>
      <p className="text-xs text-muted">
        Exams are added as 3 hours long. Plan made {shortDate(plan.createdAt.slice(0, 10))} at {formatTimeOf(plan.createdAt)}; it
        updates itself when you change courses or your time.
      </p>
    </>
  );
}

function merge(blocks: StudyBlock[], exams: Course[]): (StudyBlock | Course)[] {
  return [...blocks, ...exams].sort((a, b) => {
    const ta = "examAt" in a ? a.examAt : a.start;
    const tb = "examAt" in b ? b.examAt : b.start;
    return ta < tb ? -1 : ta > tb ? 1 : 0;
  });
}

function BlockRow({
  block: b,
  course,
  color,
  review,
  now,
  showDate,
  onMark,
}: {
  block: StudyBlock;
  course: Course;
  color: string;
  review: boolean;
  now: number;
  showDate?: boolean;
  onMark: (id: string, status: BlockStatus) => void;
}) {
  const start = toMin(b.start);
  const current = b.status === "planned" && start <= now && now < start + b.minutes;
  const muted = b.status !== "planned";
  return (
    <li className={`flex items-center gap-3 px-4 py-3 ${current ? "bg-accent-soft/60" : ""}`}>
      <span className={`w-16 shrink-0 text-sm tabular-nums ${muted ? "text-muted" : ""}`}>
        {showDate && <span className="block text-xs text-muted">{shortDate(b.start.slice(0, 10))}</span>}
        {formatTimeOf(b.start)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`flex items-center gap-2 font-medium ${b.status === "done" ? "text-muted line-through" : ""}`}>
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
          <span className="truncate">{course.name}</span>
        </span>
        <span className="block text-xs text-muted">
          {b.status === "skipped"
            ? "Skipped · time moved to later days"
            : `${review ? "Review & practice test" : "Study"} · ${formatHours(b.minutes)} · until ${formatTimeOf(fromMin(start + b.minutes))}`}
          {current && " · now"}
        </span>
      </span>
      {b.status === "planned" ? (
        <span className="flex shrink-0 gap-1">
          <button
            type="button"
            onClick={() => onMark(b.id, "done")}
            className="h-9 rounded-lg border border-line px-2.5 text-sm font-medium hover:border-accent hover:text-accent"
            aria-label={`Mark ${course.name} at ${formatTimeOf(b.start)} done`}
          >
            Done
          </button>
          <button
            type="button"
            onClick={() => onMark(b.id, "skipped")}
            className="h-9 rounded-lg px-2 text-sm text-muted hover:text-ink"
            aria-label={`Skip ${course.name} at ${formatTimeOf(b.start)}`}
          >
            Skip
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => onMark(b.id, "planned")} className="shrink-0 px-2 text-sm text-muted underline">
          {b.status === "done" ? "✓ Undo" : "Undo"}
        </button>
      )}
    </li>
  );
}
