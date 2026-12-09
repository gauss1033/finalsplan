"use client";

import { useState } from "react";
import type { Settings } from "@/lib/engine/types";
import type { BlockedTime } from "@/lib/schedule/types";
import { newId, updateSettings } from "@/lib/storage";
import { formatHours, formatClock } from "@/lib/schedule/format";
import { inputClass } from "../ui";

export function TimeSettings({ settings, hasLocked }: { settings: Settings; hasLocked: boolean }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-5">
      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor="hours" className="text-sm font-semibold">
            Hours I can study per day
          </label>
          <span className="text-sm font-semibold tabular-nums text-accent">{formatHours(settings.hoursPerDay * 60)}</span>
        </div>
        <input
          id="hours"
          type="range"
          min={1}
          max={12}
          step={0.5}
          value={settings.hoursPerDay}
          onChange={(e) => updateSettings({ hoursPerDay: Number(e.target.value) })}
          className="w-full accent-[var(--accent)]"
        />
      </div>

      <div>
        <p className="mb-1.5 text-sm font-semibold">Study between</p>
        <div className="flex items-center gap-2">
          <input
            type="time"
            aria-label="Earliest study time"
            className={`${inputClass} w-32`}
            value={settings.studyStart}
            onChange={(e) => e.target.value && updateSettings({ studyStart: e.target.value })}
          />
          <span className="text-sm text-muted">and</span>
          <input
            type="time"
            aria-label="Latest study time"
            className={`${inputClass} w-32`}
            value={settings.studyEnd}
            onChange={(e) => e.target.value && updateSettings({ studyEnd: e.target.value })}
          />
        </div>
        <p className="mt-1.5 text-xs text-muted">The night before an exam, study always wraps up by 11pm.</p>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-semibold">Times I&apos;m busy</p>
        {settings.blockedTimes.length > 0 && (
          <ul className="mb-2 space-y-1.5">
            {settings.blockedTimes.map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{b.label || "Busy"}</span>{" "}
                  <span className="text-muted">
                    · {b.date ? new Date(`${b.date}T12:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : "every day"}{" "}
                    {formatClock(b.start)}–{formatClock(b.end)}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${b.label || "busy time"}`}
                  onClick={() => updateSettings({ blockedTimes: settings.blockedTimes.filter((x) => x.id !== b.id) })}
                  className="px-2 text-muted hover:text-ink"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        {adding ? (
          <BlockedForm
            onAdd={(b) => {
              updateSettings({ blockedTimes: [...settings.blockedTimes, b] });
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="text-sm font-medium text-accent">
            + Add a busy time (class, shift, practice)
          </button>
        )}
      </div>

      {hasLocked && (
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[var(--accent)]"
            checked={settings.includeLockedInSchedule}
            onChange={(e) => updateSettings({ includeLockedInSchedule: e.target.checked })}
          />
          <span>
            <span className="font-semibold">Give locked-in courses a little review time</span>
            <span className="block text-muted">Up to 2 hours each. Their letter grade won&apos;t change either way.</span>
          </span>
        </label>
      )}
    </div>
  );
}

function BlockedForm({ onAdd, onCancel }: { onAdd: (b: BlockedTime) => void; onCancel: () => void }) {
  const [label, setLabel] = useState("");
  const [date, setDate] = useState("");
  const [start, setStart] = useState("12:00");
  const [end, setEnd] = useState("13:00");
  const valid = start < end;
  return (
    <div className="space-y-2 rounded-xl border border-line p-3">
      <input className={inputClass} placeholder="What is it? (optional)" value={label} onChange={(e) => setLabel(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input type="date" aria-label="Date (leave empty for every day)" className={`${inputClass} w-auto flex-1`} value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="time" aria-label="From" className={`${inputClass} w-28`} value={start} onChange={(e) => setStart(e.target.value)} />
        <span className="text-muted">to</span>
        <input type="time" aria-label="To" className={`${inputClass} w-28`} value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <p className="text-xs text-muted">Leave the date empty to repeat every day.</p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!valid}
          onClick={() => onAdd({ id: newId(), label: label.trim() || undefined, date: date || null, start, end })}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-ink disabled:opacity-40"
        >
          Add
        </button>
        <button type="button" onClick={onCancel} className="px-2 text-sm text-muted">
          Cancel
        </button>
      </div>
    </div>
  );
}
