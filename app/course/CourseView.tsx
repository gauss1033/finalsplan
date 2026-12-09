"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { CutoffsEditor } from "@/components/CutoffsEditor";
import { CurrentGradeInput, FinalWeightInput } from "@/components/GradeInputs";
import { NeededScoresTable } from "@/components/NeededScoresTable";
import { Card, Chip, inputClass, NumberField } from "@/components/ui";
import { analyzeCourse } from "@/lib/engine/analyze";
import { letterFor } from "@/lib/engine/grade";
import type { Confidence, Course } from "@/lib/engine/types";
import { fmt1, pct } from "@/lib/format";
import { removeCourse, updateCourse, useAppData } from "@/lib/storage";
import { formatCountdown, formatExamTime } from "@/lib/time";
import { useNow } from "@/lib/useNow";

const MATERIALS = ["Calculator", "Formula sheet", "Notes page", "Open book", "Nothing"];

export function CourseView() {
  const id = useSearchParams().get("id") ?? "";
  const data = useAppData();
  const now = useNow();
  const course = data?.courses.find((c) => c.id === id);
  const loaded = !!data;

  // Jump to the assumption a chip or nudge pointed at, once content exists.
  useEffect(() => {
    if (!loaded || !window.location.hash) return;
    const el = document.getElementById(window.location.hash.slice(1));
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.classList.add("ring-2", "ring-accent/40");
    const t = setTimeout(() => el.classList.remove("ring-2", "ring-accent/40"), 1600);
    return () => clearTimeout(t);
  }, [loaded]);

  if (!data || now === null) return <BackLink />;
  if (!course) {
    return (
      <main>
        <BackLink />
        <p className="mt-6 text-muted">This course isn&apos;t saved on this device anymore.</p>
      </main>
    );
  }
  return <CourseDetail key={course.id} course={course} gpa={data.settings.gpaScale} now={now} />;
}

export function BackLink() {
  return (
    <Link href="/" className="text-sm text-muted hover:text-ink">
      ← All finals
    </Link>
  );
}

function CourseDetail({ course, gpa, now }: { course: Course; gpa: Parameters<typeof analyzeCourse>[1]; now: number }) {
  const router = useRouter();
  const a = analyzeCourse(course, gpa);
  const set = (patch: Partial<Course>) => updateCourse(course.id, patch);
  const support = a.reason.kind === "cannot-pass";
  const workingNote = a.weightUnsure ? ` (at ${pct(a.workingWeight)})` : "";

  return (
    <main className="space-y-5">
      <BackLink />

      <header>
        <h1 className="text-2xl font-bold tracking-tight">{course.name}</h1>
        <p className="mt-0.5 text-sm text-muted">
          {formatExamTime(course.examAt)} · <span className="font-medium text-accent">{formatCountdown(course.examAt, now)}</span>
        </p>
      </header>

      <div className={`rounded-2xl p-4 ${support ? "bg-support text-support-ink" : a.locked ? "bg-locked text-locked-ink" : "bg-accent-soft"}`}>
        <p className="text-[15px] leading-snug">{a.reason.text}</p>
        {support && (
          <p className="mt-2 text-sm leading-snug">
            If any of these numbers are rough guesses, updating them below may change the picture.
          </p>
        )}
      </div>

      {a.nudges.length > 0 && (
        <ul className="space-y-1.5">
          {a.nudges.map((n) => (
            <li key={n.input}>
              <a href={`#${n.input}`} className="block rounded-xl bg-nudge px-3 py-2 text-sm text-nudge-ink">
                <span className="font-semibold">Sharpen this: </span>
                {n.text}
              </a>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <h2 className="mb-1 font-semibold">What you need on the final</h2>
        {support ? (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Show the numbers</summary>
            <NeededScoresTable rows={a.needed} />
          </details>
        ) : (
          <NeededScoresTable rows={a.needed} />
        )}
        <p className="mt-3 text-sm text-muted">
          Your course grade will land between{" "}
          <strong className="text-ink">
            {fmt1(a.range.low)}% ({letterFor(a.range.low, a.cutoffs)})
          </strong>{" "}
          with a 0 and{" "}
          <strong className="text-ink">
            {fmt1(a.range.high)}% ({letterFor(a.range.high, a.cutoffs)})
          </strong>{" "}
          with a 100{workingNote}.
        </p>
      </Card>

      {a.lenient && (
        <Card className="border-dashed">
          <h2 className="font-semibold">Scenario: a lenient curve</h2>
          <p className="mb-2 text-sm text-muted">
            A what-if, not your official scale: every cutoff 3 points lower. It goes away once you enter your
            course&apos;s real cutoffs.
          </p>
          <NeededScoresTable rows={a.lenient} compact />
        </Card>
      )}

      <section aria-labelledby="assumptions" className="space-y-3">
        <h2 id="assumptions" className="text-sm font-semibold text-muted">
          What the math assumes (tap to change)
        </h2>

        <Assumption id="current" title="Current grade">
          <CurrentGradeInput value={course.current} onChange={(v) => v && set({ current: v })} />
          {course.current.kind === "letter" && (
            <p className="mt-2 text-sm text-muted">
              Estimated: using {fmt1(a.current.value)}%, the middle of the {course.current.letter} range. Your exact %
              makes this sharper.
            </p>
          )}
          <p className="mt-2 text-sm text-muted">
            We assume your current grade covers everything except the final, so the course grade is{" "}
            {a.weightUnsure ? "(1 − weight)" : pct(1 - a.workingWeight)} × current +{" "}
            {a.weightUnsure ? "weight" : pct(a.workingWeight)} × final.
          </p>
        </Assumption>

        <Assumption id="weight" title="Final exam weight">
          <FinalWeightInput value={course.finalWeight} onChange={(v) => set({ finalWeight: v })} />
          {a.weightUnsure && (
            <p className="mt-2 text-sm text-muted">
              Showing 20%, 30% and 40%. Ranking uses 30%, the middle of that range.
            </p>
          )}
        </Assumption>

        <Assumption id="cutoffs" title="Grade cutoffs">
          <CutoffsEditor
            cutoffs={a.cutoffs}
            confirmed={a.cutoffsConfirmed}
            onSave={(c) => set({ cutoffs: c })}
            onReset={() => set({ cutoffs: undefined })}
          />
        </Assumption>

        <Assumption id="credits" title="Credit hours">
          <NumberField
            value={course.creditHours}
            onValue={(v) => v !== null && set({ creditHours: v })}
            min={0.5}
            max={12}
            className="max-w-28"
          />
          <p className="mt-2 text-sm text-muted">More credits means the grade moves your GPA more, so it ranks higher.</p>
        </Assumption>

        <Assumption id="minfinal" title="Minimum final score to pass (optional)">
          <NumberField
            value={course.minFinalToPass}
            onValue={(v) => set({ minFinalToPass: v ?? undefined })}
            min={0}
            max={100}
            placeholder="None"
            className="max-w-28"
          />
          <p className="mt-2 text-sm text-muted">Only if your syllabus says you must score at least this on the final to pass.</p>
        </Assumption>

        <Assumption id="ranking" title="For ranking">
          <p className="text-sm text-muted">
            We assume you&apos;ll score about your current grade ({fmt1(a.current.value)}) on the final, then look 10
            points either way. Here that&apos;s {a.leverage.downLetter} to {a.leverage.upLetter}
            {course.creditHours ? `, across ${course.creditHours} credits` : ""}.{" "}
            <Link href="/settings" className="underline">
              GPA scale
            </Link>
          </p>
        </Assumption>
      </section>

      <section aria-labelledby="details" className="space-y-3">
        <h2 id="details" className="text-sm font-semibold text-muted">
          Exam details
        </h2>
        <Assumption id="name" title="Course name">
          <input className={inputClass} defaultValue={course.name} onChange={(e) => e.target.value.trim() && set({ name: e.target.value.trim() })} />
        </Assumption>
        <Assumption id="when" title="Exam date and time">
          <input
            type="datetime-local"
            className={inputClass}
            defaultValue={course.examAt}
            onChange={(e) => e.target.value && set({ examAt: e.target.value.slice(0, 16) })}
          />
        </Assumption>
        <Assumption id="location" title="Location (optional)">
          <input
            className={inputClass}
            placeholder="e.g. Hall 101"
            defaultValue={course.location ?? ""}
            onChange={(e) => set({ location: e.target.value || undefined })}
          />
        </Assumption>
        <Assumption id="materials" title="Allowed materials (optional)">
          <div className="flex flex-wrap gap-1.5">
            {MATERIALS.map((m) => {
              const list = course.allowedMaterials ?? [];
              const on = list.includes(m);
              return (
                <Chip
                  key={m}
                  selected={on}
                  onClick={() => set({ allowedMaterials: on ? list.filter((x) => x !== m) : [...list, m] })}
                >
                  {m}
                </Chip>
              );
            })}
          </div>
        </Assumption>
        <Assumption id="confidence" title="How confident do you feel? (optional)">
          <div className="flex gap-1.5">
            {([1, 2, 3, 4, 5] as Confidence[]).map((n) => (
              <Chip
                key={n}
                selected={course.confidence === n}
                onClick={() => set({ confidence: course.confidence === n ? undefined : n })}
                className="w-11 px-0"
              >
                {n}
              </Chip>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">1 = shaky, 5 = solid. This will shape study hours in the schedule.</p>
        </Assumption>
      </section>

      <button
        type="button"
        onClick={() => {
          if (window.confirm(`Remove ${course.name} from this device?`)) {
            removeCourse(course.id);
            router.push("/");
          }
        }}
        className="text-sm text-muted underline"
      >
        Remove this course
      </button>
    </main>
  );
}

function Assumption({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-6 rounded-2xl border border-line bg-surface p-4 transition-shadow">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}
