"use client";

import { useState, type ReactNode } from "react";

export function Chip({
  selected,
  onClick,
  children,
  className = "",
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-10 rounded-full border px-3.5 text-sm font-medium transition-colors ${
        selected
          ? "border-accent bg-accent text-accent-ink"
          : "border-line bg-surface text-ink hover:border-muted"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Label({ children, htmlFor, hint }: { children: ReactNode; htmlFor?: string; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {children}
      </label>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-line bg-surface px-3 text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25";

/**
 * Number input that keeps its own text while typing and reports a value only when it parses
 * and is in range (null otherwise).
 */
export function NumberField({
  id,
  value,
  onValue,
  min,
  max,
  step = "any",
  placeholder,
  suffix,
  className = "",
}: {
  id?: string;
  value: number | undefined;
  onValue: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: string;
  placeholder?: string;
  suffix?: string;
  className?: string;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  return (
    <div className={`relative ${className}`}>
      <input
        id={id}
        inputMode="decimal"
        type="number"
        step={step}
        min={min}
        max={max}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = e.target.value.trim() === "" ? NaN : Number(e.target.value);
          const ok = Number.isFinite(n) && (min === undefined || n >= min) && (max === undefined || n <= max);
          onValue(ok ? n : null);
        }}
        className={`${inputClass} ${suffix ? "pr-9" : ""}`}
      />
      {suffix && (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">
          {suffix}
        </span>
      )}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>{children}</div>;
}
