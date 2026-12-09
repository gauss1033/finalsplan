import { parseLocal, toLocalInput } from "../time";

/** Local "YYYY-MM-DDTHH:mm" → epoch minutes. */
export const toMin = (local: string) => Math.round(parseLocal(local).getTime() / 60_000);

/** Epoch minutes → local "YYYY-MM-DDTHH:mm". */
export const fromMin = (m: number) => toLocalInput(new Date(m * 60_000));

export const dateOfMin = (m: number) => fromMin(m).slice(0, 10);

/** Epoch minutes for a local date + "HH:mm". */
export const at = (date: string, hhmm: string) => toMin(`${date}T${hhmm}`);

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return toLocalInput(new Date(y, m - 1, d + n)).slice(0, 10);
}

export const ceilTo = (m: number, step: number) => Math.ceil(m / step) * step;
export const floorTo = (m: number, step: number) => Math.floor(m / step) * step;
