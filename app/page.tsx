"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CourseCard } from "@/components/CourseCard";
import { QuickAddForm } from "@/components/QuickAddForm";
import { Card } from "@/components/ui";
import { analyzeCourse } from "@/lib/engine/analyze";
import { rankCourses } from "@/lib/engine/priority";
import { formatExamTime, isPast } from "@/lib/time";
import { useAppData } from "@/lib/storage";
import { useNow } from "@/lib/useNow";

export default function Dashboard() {
  const data = useAppData();
  const now = useNow();
  const [adding, setAdding] = useState(false);

  const { upcoming, finished } = useMemo(() => {
    if (!data || now === null) return { upcoming: [], finished: [] };
    const items = data.courses.map((course) => {
      const analysis = analyzeCourse(course, data.settings.gpaScale);
      return {
        course,
        analysis,
        leverage: analysis.leverage.leverage,
        locked: analysis.locked !== null,
        examAt: course.examAt,
      };
    });
    return {
      upcoming: rankCourses(items.filter((i) => !isPast(i.examAt, now))),
      finished: items.filter((i) => isPast(i.examAt, now)).sort((a, b) => (a.examAt < b.examAt ? 1 : -1)),
    };
  }, [data, now]);

  if (!data || now === null) return <Header />;

  const empty = data.courses.length === 0;

  return (
    <main>
      <Header showSettings={!empty} />

      {empty ? (
        <>
          <p className="mb-5 mt-1 text-[15px] text-muted">
            Add one final to start. You&apos;ll see what score you need for each grade right away, and you can
            add more detail whenever you like.
          </p>
          <Card>
            <QuickAddForm />
          </Card>
        </>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section aria-labelledby="ranked">
              <div className="mb-2 mt-1 flex items-baseline justify-between">
                <h2 id="ranked" className="text-sm font-semibold text-muted">
                  Where your study time counts most
                </h2>
              </div>
              <ol className="space-y-3">
                {upcoming.map((i, idx) => (
                  <li key={i.course.id}>
                    <CourseCard course={i.course} analysis={i.analysis} rank={idx + 1} now={now} />
                  </li>
                ))}
              </ol>
              <HowRanked />
            </section>
          )}

          <div className="mt-5">
            {adding ? (
              <Card>
                <h2 className="mb-4 font-semibold">Add another final</h2>
                <QuickAddForm onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
              </Card>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="h-12 w-full rounded-xl border border-dashed border-muted/50 font-medium text-accent hover:bg-surface"
              >
                + Add another final
              </button>
            )}
          </div>

          {finished.length > 0 && (
            <section className="mt-8" aria-labelledby="finished">
              <h2 id="finished" className="mb-2 text-sm font-semibold text-muted">
                Finished
              </h2>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
                {finished.map((i) => (
                  <li key={i.course.id}>
                    <Link href={`/course/?id=${encodeURIComponent(i.course.id)}`} className="flex justify-between px-4 py-3 text-sm">
                      <span className="font-medium">{i.course.name}</span>
                      <span className="text-muted">{formatExamTime(i.course.examAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

function Header({ showSettings }: { showSettings?: boolean }) {
  return (
    <header className="mb-3 flex items-center justify-between">
      <h1 className="text-xl font-bold tracking-tight">
        Finals<span className="text-accent">Plan</span>
      </h1>
      {showSettings && (
        <Link href="/settings" className="text-sm text-muted hover:text-ink">
          GPA scale
        </Link>
      )}
    </header>
  );
}

function HowRanked() {
  return (
    <details className="mt-3 text-sm text-muted">
      <summary className="cursor-pointer select-none">How is this ranked?</summary>
      <div className="mt-2 space-y-2 rounded-xl bg-surface-2 p-3 leading-relaxed">
        <p>
          We assume you&apos;ll score about your current grade on the final. Then we check how your GPA would
          move if you scored 10 points higher or 10 points lower, and multiply that by credit hours. A bigger
          swing means an extra hour of studying is worth more.
        </p>
        <p>
          When two courses are close, the sooner exam goes first. Courses whose letter grade can&apos;t change go
          last.
        </p>
      </div>
    </details>
  );
}
