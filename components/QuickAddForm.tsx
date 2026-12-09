"use client";

import { useState, type FormEvent } from "react";
import { DEFAULT_CREDIT_HOURS } from "@/lib/engine/defaults";
import type { CurrentGrade, FinalWeight } from "@/lib/engine/types";
import { addCourse } from "@/lib/storage";
import { CurrentGradeInput, FinalWeightInput } from "./GradeInputs";
import { inputClass, Label } from "./ui";

export function QuickAddForm({ onDone, onCancel }: { onDone?: () => void; onCancel?: () => void }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [current, setCurrent] = useState<CurrentGrade | null>(null);
  const [weight, setWeight] = useState<FinalWeight>({ kind: "unsure" });
  const [formKey, setFormKey] = useState(0);
  const [tried, setTried] = useState(false);

  const missing = [!name.trim() && "course name", !date && "exam date", !current && "current grade"].filter(
    Boolean,
  ) as string[];

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (missing.length || !current) return;
    addCourse({
      name: name.trim(),
      examAt: `${date}T${time || "09:00"}`,
      current,
      finalWeight: weight,
      creditHours: DEFAULT_CREDIT_HOURS,
    });
    setName("");
    setDate("");
    setTime("09:00");
    setCurrent(null);
    setWeight({ kind: "unsure" });
    setTried(false);
    setFormKey((k) => k + 1);
    onDone?.();
  }

  return (
    <form onSubmit={submit} key={formKey} className="space-y-5" noValidate>
      <div>
        <Label htmlFor="qa-name">Course</Label>
        <input
          id="qa-name"
          className={inputClass}
          placeholder="e.g. Organic Chemistry"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
        />
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <Label htmlFor="qa-date">Exam date</Label>
          <input id="qa-date" type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="qa-time">Time</Label>
          <input
            id="qa-time"
            type="time"
            className={`${inputClass} w-32`}
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
      </div>

      <div>
        <Label htmlFor="qa-current" hint="Everything except the final">
          Current grade
        </Label>
        <CurrentGradeInput id="qa-current" value={current} onChange={setCurrent} />
      </div>

      <div>
        <Label hint="From your syllabus">How much is the final worth?</Label>
        <FinalWeightInput value={weight} onChange={setWeight} />
      </div>

      {tried && missing.length > 0 && (
        <p className="text-sm text-muted" role="status">
          Just need the {missing.join(", ").replace(/, ([^,]*)$/, " and $1")}.
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          className="h-12 flex-1 rounded-xl bg-accent font-semibold text-accent-ink transition-opacity hover:opacity-90"
        >
          See what I need
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-12 rounded-xl border border-line px-4 font-medium text-muted"
          >
            Cancel
          </button>
        )}
      </div>
      <p className="text-xs text-muted">Saved only on this device. Nothing is sent anywhere.</p>
    </form>
  );
}
