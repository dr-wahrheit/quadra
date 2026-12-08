import { describe, it, expect } from "vitest";
import { monthlyInstallmentDates } from "./persistence";
describe("Scadenze mensili delle rate uguali", () => {
  it("mantiene il giorno originario dopo febbraio e gestisce gli anni bisestili", () => {
    expect(monthlyInstallmentDates("2027-01-31", 3)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
    expect(monthlyInstallmentDates("2028-01-31", 3)).toEqual([
      "2028-01-31",
      "2028-02-29",
      "2028-03-31",
    ]);
  });
  it("genera cento scadenze senza saltare mesi e attraversa dicembre", () => {
    const dates = monthlyInstallmentDates("2026-12-10", 100);
    expect(dates).toHaveLength(100);
    expect(new Set(dates).size).toBe(100);
    expect(dates[1]).toBe("2027-01-10");
    expect(dates.at(-1)).toBe("2035-03-10");
  });
  it("rifiuta date invalide, conteggi frazionari, zero e dimensioni eccessive", () => {
    for (const count of [0, -1, 1.5, NaN, Infinity, 1201])
      expect(() => monthlyInstallmentDates("2026-12-02", count)).toThrow();
    expect(() => monthlyInstallmentDates("2026-02-30", 3)).toThrow();
    expect(monthlyInstallmentDates("2026-12-02", 1)).toEqual(["2026-12-02"]);
  });
});
