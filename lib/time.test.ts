import { describe, expect, it } from "vitest";
import { formatCountdown, isPast, parseLocal } from "./time";

const now = parseLocal("2026-12-09T18:00").getTime();

describe("countdown", () => {
  it("formats days, hours and minutes", () => {
    expect(formatCountdown("2026-12-12T21:00", now)).toBe("in 3 days, 3 hr");
    expect(formatCountdown("2026-12-10T18:00", now)).toBe("in 1 day");
    expect(formatCountdown("2026-12-10T09:30", now)).toBe("in 15 hr 30 min");
    expect(formatCountdown("2026-12-09T18:40", now)).toBe("in 40 min");
    expect(formatCountdown("2026-12-09T17:00", now)).toBe("finished");
  });

  it("isPast", () => {
    expect(isPast("2026-12-09T17:59", now)).toBe(true);
    expect(isPast("2026-12-09T18:01", now)).toBe(false);
  });
});
