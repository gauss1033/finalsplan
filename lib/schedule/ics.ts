import { fromMin, toMin } from "./clock";
import { EXAM_LENGTH } from "./days";
import type { StudyBlock } from "./types";

export interface IcsCourse {
  id: string;
  name: string;
  examAt: string;
  location?: string;
  allowedMaterials?: string[];
}

/** "2026-12-15T09:00" → "20261215T090000" (floating local time: the calendar uses the device's zone). */
const icsLocal = (local: string) => `${local.replace(/[-:]/g, "")}00`;

function icsUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Fold lines longer than 75 octets (RFC 5545 §3.1). */
export function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (size + n > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function event(fields: [string, string | undefined][]): string[] {
  return [
    "BEGIN:VEVENT",
    ...fields.filter((f): f is [string, string] => f[1] !== undefined).map(([k, v]) => fold(`${k}:${v}`)),
    "END:VEVENT",
  ];
}

/** Calendar with every exam and every study block that wasn't skipped. */
export function buildIcs(
  courses: IcsCourse[],
  blocks: StudyBlock[],
  reviewIds: Set<string>,
  stamp: Date,
): string {
  const names = new Map(courses.map((c) => [c.id, c.name]));
  const dtstamp = icsUtc(stamp);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FinalsPlan//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Finals"];

  for (const c of courses) {
    const materials = c.allowedMaterials?.length ? `Allowed: ${c.allowedMaterials.join(", ")}` : undefined;
    lines.push(
      ...event([
        ["UID", `exam-${c.id}@finalsplan`],
        ["DTSTAMP", dtstamp],
        ["DTSTART", icsLocal(c.examAt)],
        ["DTEND", icsLocal(fromMin(toMin(c.examAt) + EXAM_LENGTH))],
        ["SUMMARY", escapeText(`Final: ${c.name}`)],
        ["LOCATION", c.location ? escapeText(c.location) : undefined],
        ["DESCRIPTION", materials ? escapeText(materials) : undefined],
      ]),
    );
  }

  for (const b of blocks) {
    if (b.status === "skipped") continue;
    const name = names.get(b.courseId);
    if (!name) continue;
    const kind = reviewIds.has(b.id) ? "Review & practice test" : "Study";
    lines.push(
      ...event([
        ["UID", `${b.id.replace(/[^A-Za-z0-9-]/g, "")}@finalsplan`],
        ["DTSTAMP", dtstamp],
        ["DTSTART", icsLocal(b.start)],
        ["DTEND", icsLocal(fromMin(toMin(b.start) + b.minutes))],
        ["SUMMARY", escapeText(`${kind}: ${name}`)],
      ]),
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
