import { describe, expect, it } from "vitest";
import {
  applyFinanceCommand,
  createWorkspace,
  persistentAvailability,
  type FinanceCommand,
  type PersistentWorkspace,
} from "./persistence";
const today = "2026-12-03";
const run = (s: PersistentWorkspace, operation: FinanceCommand["operation"]) =>
  applyFinanceCommand(
    s,
    { id: `c-${s.version}`, workspaceId: s.id, expectedVersion: s.version, operation },
    "owner",
    today,
  );
const fresh = () => {
  let s = createWorkspace({ id: "space", ownerId: "owner", startDate: "2026-12-02" });
  s = run(s, {
    type: "createAccount",
    account: {
      id: "a",
      name: "Test",
      short: "T",
      color: "mps",
      currency: "EUR",
      role: "operativo",
      access: "immediata",
      openingDate: s.startDate,
      openingBalanceCents: 10000,
    },
  });
  s = run(s, {
    type: "createFund",
    fund: { id: "f", name: "Test", role: "operativo", targetCents: 5000, targetDate: null },
  });
  return run(s, {
    type: "allocateOpening",
    entry: { id: "e", fundId: "f", date: s.startDate, kind: "opening", amountCents: 2000 },
  });
};
describe("Data iniziale durante la configurazione", () => {
  it("aggiorna saldi e accantonamenti insieme, conserva importi e non muta l'originale", () => {
    const s = fresh();
    const after = run(s, { type: "updateSetupStartDate", startDate: "2026-12-01" });
    expect(after.startDate).toBe("2026-12-01");
    expect(after.accounts[0]?.openingDate).toBe(after.startDate);
    expect(after.openingEntries[0]?.date).toBe(after.startDate);
    expect(persistentAvailability(after, today)).toEqual(persistentAvailability(s, today));
    expect(s.startDate).toBe("2026-12-02");
  });
  it("rifiuta date invalide e future senza modifiche", () => {
    for (const startDate of ["2026-02-30", "2026-12-04"]) {
      const s = fresh();
      expect(() => run(s, { type: "updateSetupStartDate", startDate })).toThrow();
      expect(s.startDate).toBe("2026-12-02");
    }
  });
  it("protegge scadenze esistenti senza spostarle", () => {
    for (const operation of [
      {
        type: "createRecurring",
        rule: {
          id: "r",
          description: "Affitto",
          amountCents: 1000,
          accountId: "a",
          fundId: null,
          firstDate: "2026-12-02",
          frequency: "monthly",
        },
      },
      {
        type: "createLiability",
        liability: {
          id: "l",
          provider: "Test",
          description: "Rata",
          installments: [
            { id: "i", dueDate: "2026-12-02", amountCents: 1000, accountId: "a", fundId: null },
          ],
        },
      },
    ] as FinanceCommand["operation"][]) {
      const s = run(fresh(), operation);
      expect(() => run(s, { type: "updateSetupStartDate", startDate: today })).toThrow(
        "supera una scadenza",
      );
      const after = run(s, { type: "updateSetupStartDate", startDate: "2026-12-01" });
      expect(after.liabilities).toEqual(s.liabilities);
      expect(after.recurringRules).toEqual(s.recurringRules);
    }
  });
  it("consente il reinvio identico ma rifiuta versioni obsolete e modifiche dopo il completamento", () => {
    const s = fresh(),
      command = {
        id: "date",
        workspaceId: s.id,
        expectedVersion: s.version,
        operation: { type: "updateSetupStartDate" as const, startDate: "2026-12-01" },
      };
    const next = applyFinanceCommand(s, command, "owner", today);
    expect(applyFinanceCommand(next, command, "owner", today)).toEqual(next);
    expect(() => applyFinanceCommand(next, { ...command, id: "stale" }, "owner", today)).toThrow(
      "altro dispositivo",
    );
    expect(() =>
      run(run(next, { type: "completeSetup" }), { type: "updateSetupStartDate", startDate: today }),
    ).toThrow("già completata");
  });
  it("non riscrive una bozza che contiene uno storico", () => {
    const s = fresh();
    s.snapshots.push({
      id: "s",
      accountId: "a",
      date: s.startDate,
      registeredCents: 10000,
      observedCents: 10000,
      reason: "Test",
      movementIds: [],
    });
    expect(() => run(s, { type: "updateSetupStartDate", startDate: "2026-12-01" })).toThrow(
      "storico",
    );
  });
});
