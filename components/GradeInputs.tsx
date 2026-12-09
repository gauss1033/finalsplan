"use client";

import { useState } from "react";
import { WEIGHT_CHOICES } from "@/lib/engine/defaults";
import { LETTERS, type CurrentGrade, type FinalWeight } from "@/lib/engine/types";
import { Chip, NumberField } from "./ui";

/** Current grade as a percent, or a rough letter estimate. Reports null while incomplete. */
export function CurrentGradeInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: CurrentGrade | null;
  onChange: (v: CurrentGrade | null) => void;
}) {
  const [mode, setMode] = useState<"percent" | "letter">(value?.kind ?? "percent");
  return (
    <div>
      <div className="mb-2 inline-flex rounded-full border border-line bg-surface-2 p-0.5 text-sm">
        {(["percent", "letter"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => {
              setMode(m);
              if (value && value.kind !== m) onChange(null);
            }}
            className={`rounded-full px-3.5 py-1.5 font-medium ${
              mode === m ? "bg-surface text-ink shadow-sm" : "text-muted"
            }`}
          >
            {m === "percent" ? "I know my %" : "Rough letter"}
          </button>
        ))}
      </div>
      {mode === "percent" ? (
        <NumberField
          id={id}
          value={value?.kind === "percent" ? value.value : undefined}
          onValue={(v) => onChange(v === null ? null : { kind: "percent", value: v })}
          min={0}
          max={110}
          placeholder="e.g. 85"
          suffix="%"
          className="max-w-36"
        />
      ) : (
        <div className="grid grid-cols-6 gap-1.5">
          {LETTERS.map((l) => (
            <Chip
              key={l}
              selected={value?.kind === "letter" && value.letter === l}
              onClick={() => onChange({ kind: "letter", letter: l })}
              className="px-0"
            >
              {l}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}

/** Quick-pick final weight: 20/30/40/50%, custom, or "not sure". */
export function FinalWeightInput({
  value,
  onChange,
}: {
  value: FinalWeight;
  onChange: (v: FinalWeight) => void;
}) {
  const isPreset = value.kind === "known" && (WEIGHT_CHOICES as readonly number[]).includes(value.value);
  const [custom, setCustom] = useState(value.kind === "known" && !isPreset);
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {WEIGHT_CHOICES.map((w) => (
          <Chip
            key={w}
            selected={!custom && value.kind === "known" && value.value === w}
            onClick={() => {
              setCustom(false);
              onChange({ kind: "known", value: w });
            }}
          >
            {Math.round(w * 100)}%
          </Chip>
        ))}
        <Chip selected={custom} onClick={() => setCustom(true)}>
          Custom
        </Chip>
        <Chip
          selected={!custom && value.kind === "unsure"}
          onClick={() => {
            setCustom(false);
            onChange({ kind: "unsure" });
          }}
        >
          Not sure
        </Chip>
      </div>
      {custom && (
        <NumberField
          value={value.kind === "known" ? Math.round(value.value * 1000) / 10 : undefined}
          onValue={(v) => v !== null && onChange({ kind: "known", value: v / 100 })}
          min={1}
          max={100}
          placeholder="e.g. 35"
          suffix="%"
          className="mt-2 max-w-36"
        />
      )}
    </div>
  );
}
