/** Parse "YYYY-MM-DDTHH:mm" as local wall-clock time. */
export function parseLocal(examAt: string): Date {
  const [date, time = "00:00"] = examAt.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** "in 3 days, 4 hr", "in 5 hr 20 min", "in 40 min", or "finished". */
export function formatCountdown(examAt: string, nowMs: number): string {
  const diff = parseLocal(examAt).getTime() - nowMs;
  if (diff <= 0) return "finished";
  if (diff < HOUR) return `in ${Math.max(1, Math.floor(diff / MIN))} min`;
  if (diff < DAY) {
    const h = Math.floor(diff / HOUR);
    const m = Math.floor((diff % HOUR) / MIN);
    return m ? `in ${h} hr ${m} min` : `in ${h} hr`;
  }
  const days = Math.floor(diff / DAY);
  const h = Math.floor((diff % DAY) / HOUR);
  return `in ${days} day${days === 1 ? "" : "s"}${h ? `, ${h} hr` : ""}`;
}

export function formatExamTime(examAt: string): string {
  const d = parseLocal(examAt);
  const date = d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${date} · ${time}`;
}

export function isPast(examAt: string, nowMs: number): boolean {
  return parseLocal(examAt).getTime() <= nowMs;
}
