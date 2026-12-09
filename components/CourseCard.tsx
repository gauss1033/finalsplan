"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { CourseAnalysis } from "@/lib/engine/analyze";
import type { Course } from "@/lib/engine/types";
import { currentLabel, describeNeeded, relevantRows, weightLabel } from "@/lib/format";
import { formatCountdown, formatExamTime } from "@/lib/time";

export function CourseCard({
  course,
  analysis: a,
  rank,
  now,
}: {
  course: Course;
  analysis: CourseAnalysis;
  rank: number;
  now: number;
}) {
  const href = `/course/?id=${encodeURIComponent(course.id)}`;
  const support = a.reason.kind === "cannot-pass";
  const locked = a.locked !== null && !support;
  const tone = support
    ? "border-support bg-support"
    : locked
      ? "border-line bg-locked"
      : "border-line bg-surface";

  return (
    <article className={`rounded-2xl border p-4 ${tone}`}>
      <Link href={href} className="block">
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
              locked || support ? "bg-surface-2 text-muted" : "bg-accent-soft text-accent"
            }`}
            aria-label={`Priority ${rank}`}
          >
            {rank}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="truncate text-base font-semibold">{course.name}</h3>
              <span className="shrink-0 text-sm font-medium text-accent">{formatCountdown(course.examAt, now)}</span>
            </div>
            <p className="text-xs text-muted">{formatExamTime(course.examAt)}</p>
          </div>
        </div>

        <p className={`mt-3 text-[15px] leading-snug ${support ? "text-support-ink" : locked ? "text-locked-ink" : ""}`}>
          {a.reason.text}
        </p>

        {!locked && !support && (
          <dl className="mt-3 grid grid-cols-3 gap-1.5">
            {relevantRows(a.needed).map((row) => {
              const d = describeNeeded(row);
              return (
                <div key={row.letter} className="rounded-xl bg-surface-2 px-2.5 py-2">
                  <dt className="text-xs text-muted">{row.letter} needs</dt>
                  <dd className="text-sm font-semibold tabular-nums">{d.label}</dd>
                </div>
              );
            })}
          </dl>
        )}
        {!locked && !support && a.weightUnsure && (
          <p className="mt-1.5 text-xs text-muted">Ranges cover a final worth 20–40%. 100+ means out of reach at some weights.</p>
        )}
      </Link>

      {a.nudges.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {a.nudges.map((n) => (
            <li key={n.input}>
              <Link
                href={`${href}#${n.input}`}
                className="block rounded-xl bg-nudge px-3 py-2 text-sm text-nudge-ink"
              >
                <span className="font-semibold">Sharpen this: </span>
                {n.text}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
        <AssumptionChip href={`${href}#current`} estimated={a.current.estimated}>
          Now {currentLabel(course, a.current.value)}
          {a.current.estimated && " (est.)"}
        </AssumptionChip>
        <AssumptionChip href={`${href}#weight`} estimated={a.weightUnsure}>
          Final {weightLabel(course)}
        </AssumptionChip>
        <AssumptionChip href={`${href}#cutoffs`} estimated={!a.cutoffsConfirmed}>
          {a.cutoffsConfirmed ? "Your cutoffs" : "Standard cutoffs"}
        </AssumptionChip>
        <AssumptionChip href={`${href}#credits`}>{course.creditHours} credits</AssumptionChip>
      </div>
    </article>
  );
}

function AssumptionChip({
  href,
  estimated,
  children,
}: {
  href: string;
  estimated?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-2.5 py-1 ${
        estimated ? "border-dashed border-muted/60 text-muted" : "border-line text-muted"
      } hover:text-ink`}
    >
      {children}
    </Link>
  );
}
