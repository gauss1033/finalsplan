import { parseLocal } from "../time";
import { addDays } from "./clock";

/** 90 → "1.5 h", 60 → "1 h", 45 → "45 min". */
export function formatHours(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.round((minutes / 60) * 10) / 10;
  return `${h} h`;
}

/** "13:30" → "1:30 PM" in the viewer's locale. */
export function formatClock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** Local "YYYY-MM-DDTHH:mm" → "9:00 AM". */
export const formatTimeOf = (local: string) => formatClock(local.slice(11, 16));

export function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  return parseLocal(`${date}T12:00`).toLocaleDateString(undefined, { weekday: "long" });
}

export function shortDate(date: string): string {
  return parseLocal(`${date}T12:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
