import { afterEach, describe, expect, it, vi } from "vitest";
import { serviceClock } from "@/lib/no-show";

afterEach(() => vi.restoreAllMocks());
describe("serviceClock su browser datati", () => {
  it("converte l'orario a 12 ore con PM", () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts").mockReturnValue([
      { type: "year", value: "2026" }, { type: "month", value: "12" }, { type: "day", value: "08" },
      { type: "hour", value: "08" }, { type: "minute", value: "08" }, { type: "dayPeriod", value: "p.m." },
    ]);
    expect(serviceClock(new Date())).toEqual({ date: "2026-12-08", minutes: 20 * 60 + 8 });
  });
  it("tratta 24 come mezzanotte", () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts").mockReturnValue([
      { type: "year", value: "2026" }, { type: "month", value: "12" }, { type: "day", value: "09" },
      { type: "hour", value: "24" }, { type: "minute", value: "05" },
    ]);
    expect(serviceClock(new Date()).minutes).toBe(5);
  });
});
