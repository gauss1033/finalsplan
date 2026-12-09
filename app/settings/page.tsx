"use client";

import Link from "next/link";
import { useState } from "react";
import { Card, NumberField } from "@/components/ui";
import { DEFAULT_GPA_SCALE } from "@/lib/engine/defaults";
import { LETTERS } from "@/lib/engine/types";
import { updateSettings, useAppData } from "@/lib/storage";

export default function SettingsPage() {
  const data = useAppData();
  const [resetKey, setResetKey] = useState(0);
  if (!data) return null;
  const scale = data.settings.gpaScale;

  return (
    <main className="space-y-4">
      <Link href="/" className="text-sm text-muted hover:text-ink">
        ← All finals
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">GPA scale</h1>
      <p className="text-sm text-muted">
        Grade points per letter, used to rank courses. Most US schools use this scale; change it if yours differs.
      </p>
      <Card>
        <div key={resetKey} className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {LETTERS.map((l) => (
            <label key={l} className="text-xs font-semibold">
              {l}
              <NumberField
                value={scale[l]}
                onValue={(v) => v !== null && updateSettings({ gpaScale: { ...scale, [l]: v } })}
                min={0}
                max={5}
                className="mt-1"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            updateSettings({ gpaScale: { ...DEFAULT_GPA_SCALE } });
            setResetKey((k) => k + 1);
          }}
          className="mt-4 text-sm text-muted underline"
        >
          Reset to standard
        </button>
      </Card>
    </main>
  );
}
