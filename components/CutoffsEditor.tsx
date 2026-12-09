"use client";

import { useState } from "react";
import { DEFAULT_CUTOFFS } from "@/lib/engine/defaults";
import { PASSING_LETTERS, type Cutoffs } from "@/lib/engine/types";
import { NumberField } from "./ui";

export function CutoffsEditor({
  cutoffs,
  confirmed,
  onSave,
  onReset,
}: {
  cutoffs: Cutoffs;
  confirmed: boolean;
  onSave: (c: Cutoffs) => void;
  onReset: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, number | null>>({ ...cutoffs });
  const [fillKey, setFillKey] = useState(0);

  const values = PASSING_LETTERS.map((l) => draft[l]);
  const complete = values.every((v) => v !== null && v !== undefined);
  const descending = complete && values.every((v, i) => i === 0 || (v as number) < (values[i - 1] as number));

  if (!editing) {
    return (
      <div>
        <p className="text-sm text-muted">
          {confirmed
            ? "Using your course's cutoffs."
            : "Using the standard scale (A 93, A- 90, B+ 87 … D- 60). Many courses match it, but check your syllabus."}
        </p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setDraft({ ...cutoffs });
              setEditing(true);
            }}
            className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium"
          >
            {confirmed ? "Edit cutoffs" : "Enter my course's cutoffs"}
          </button>
          {confirmed && (
            <button type="button" onClick={onReset} className="px-2 text-sm text-muted underline">
              Back to standard
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-2 text-sm text-muted">Minimum course % for each letter.</p>
      <div key={fillKey} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {PASSING_LETTERS.map((l) => (
          <label key={l} className="text-xs font-semibold">
            {l}
            <NumberField
              value={draft[l] ?? undefined}
              onValue={(v) => setDraft((d) => ({ ...d, [l]: v }))}
              min={0}
              max={100}
              className="mt-1"
            />
          </label>
        ))}
      </div>
      {complete && !descending && (
        <p className="mt-2 text-sm text-nudge-ink">Each cutoff should be lower than the one above it.</p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={!descending}
          onClick={() => {
            onSave(draft as Cutoffs);
            setEditing(false);
          }}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-ink disabled:opacity-40"
        >
          Save as my course&apos;s cutoffs
        </button>
        <button type="button" onClick={() => setEditing(false)} className="px-2 text-sm text-muted">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft({ ...DEFAULT_CUTOFFS });
            setFillKey((k) => k + 1);
          }}
          className="ml-auto px-2 text-sm text-muted underline"
        >
          Fill standard
        </button>
      </div>
    </div>
  );
}
