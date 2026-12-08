import { describe, it, expect } from "vitest";
import {
  createWorkspace,
  applyFinanceCommand,
  persistentAvailability,
  persistentFundBalanceCents,
  type FinanceCommand,
  type PersistentWorkspace,
} from "./persistence";
const date = "2026-12-02";
const run = (s: PersistentWorkspace, operation: FinanceCommand["operation"]) =>
  applyFinanceCommand(
    s,
    { id: `c-${s.version}`, workspaceId: s.id, expectedVersion: s.version, operation },
    "owner",
    date,
  );
const fresh = () =>
  run(createWorkspace({ id: "space", ownerId: "owner", startDate: date }), {
    type: "createAccount",
    account: {
      id: "a",
      name: "Test",
      short: "T",
      color: "mps",
      currency: "EUR",
      role: "operativo",
      access: "immediata",
      openingDate: date,
      openingBalanceCents: 10000,
    },
  });
const fund = {
  id: "f",
  name: "Biciclette",
  role: "operativo" as const,
  targetCents: 0,
  targetDate: null,
};
const entry = { id: "e", fundId: "f", date, kind: "opening" as const, amountCents: 2550 };
describe("Creazione atomica del salvadanaio", () => {
  it("crea una sola volta salvadanaio e accantonamento anche dopo reinvio", () => {
    const s = fresh(),
      command = {
        id: "fund",
        workspaceId: s.id,
        expectedVersion: s.version,
        operation: { type: "createFund" as const, fund, openingEntry: entry },
      };
    const next = applyFinanceCommand(s, command, "owner", date);
    expect(next.funds).toHaveLength(1);
    expect(next.openingEntries).toEqual([entry]);
    expect(next.accounts[0]?.openingBalanceCents).toBe(10000);
    expect(applyFinanceCommand(next, command, "owner", date)).toEqual(next);
  });
  it("non lascia un salvadanaio parziale se saldo, data o riferimento non sono validi", () => {
    for (const invalid of [
      { ...entry, amountCents: 10001 },
      { ...entry, date: "2026-12-01" },
      { ...entry, fundId: "other" },
      { ...entry, amountCents: -1 },
    ]) {
      const s = fresh();
      expect(() => run(s, { type: "createFund", fund, openingEntry: invalid })).toThrow();
      expect(s.funds).toHaveLength(0);
      expect(s.openingEntries).toHaveLength(0);
    }
  });
  it("permette di partire da zero e protegge il perimetro di riserva", () => {
    expect(run(fresh(), { type: "createFund", fund }).openingEntries).toHaveLength(0);
    expect(() =>
      run(fresh(), { type: "createFund", fund: { ...fund, role: "riserva" }, openingEntry: entry }),
    ).toThrow("copertura");
  });
});

const funded = () => run(fresh(), { type: "createFund", fund, openingEntry: entry });
const update = {
  type: "updateSetupFund" as const,
  fund,
  openingAmountCents: 3000,
  openingEntryId: "new-entry",
};
describe("Modifica e rimozione dei salvadanai in configurazione", () => {
  it("modifica un saldo composto da più voci, compreso zero, senza eliminare record", () => {
    const s = run(funded(), {
      type: "allocateOpening",
      entry: { ...entry, id: "e2", amountCents: 1000 },
    });
    const after = run(s, { ...update, fund: { ...fund, name: "Bici" } });
    expect(after.funds[0]?.name).toBe("Bici");
    expect(persistentFundBalanceCents(after, "f")).toBe(3000);
    expect(after.openingEntries.map((e) => e.id)).toEqual(["e", "e2"]);
    const zero = run(after, { ...update, openingAmountCents: 0 });
    expect(persistentFundBalanceCents(zero, "f")).toBe(0);
    expect(zero.openingEntries).toHaveLength(2);
    expect(persistentFundBalanceCents(s, "f")).toBe(3550);
  });
  it("permette un primo accantonamento su un salvadanaio nato a zero e blocca scoperture", () => {
    const empty = run(fresh(), { type: "createFund", fund });
    expect(persistentFundBalanceCents(run(empty, update), "f")).toBe(3000);
    expect(() => run(funded(), { ...update, openingAmountCents: 10001 })).toThrow("copertura");
    expect(() => run(funded(), { ...update, fund: { ...fund, role: "riserva" } })).toThrow(
      "copertura",
    );
  });
  it("archivia senza cambiare patrimonio e rende nuovamente libero l’importo", () => {
    const s = funded(),
      before = persistentAvailability(s, date),
      after = run(s, { type: "removeSetupFund", fundId: "f" });
    expect(after.funds[0]?.archived).toBe(true);
    expect(after.openingEntries).toEqual(s.openingEntries);
    const totals = persistentAvailability(after, date);
    expect(totals.netWorthCents).toBe(before.netWorthCents);
    expect(totals.operatingFreeCents).toBe(10000);
    expect(() => persistentFundBalanceCents(after, "f")).toThrow("non trovato");
    expect(() => run(after, { type: "allocateOpening", entry: { ...entry, id: "new" } })).toThrow(
      "non trovato",
    );
    expect(() => run(after, update)).toThrow("non trovato");
    const complete = run(after, { type: "completeSetup" });
    expect(() =>
      run(complete, { type: "allocateFund", fundId: "f", amountCents: 100, date }),
    ).toThrow();
  });
  it("protegge rate e ricorrenze collegate dalla rimozione e da cambi di perimetro", () => {
    for (const operation of [
      {
        type: "createRecurring",
        rule: {
          id: "r",
          description: "Affitto",
          amountCents: 1000,
          accountId: "a",
          fundId: "f",
          firstDate: date,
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
            { id: "i", dueDate: date, amountCents: 1000, accountId: "a", fundId: "f" },
          ],
        },
      },
    ] as FinanceCommand["operation"][]) {
      const s = run(funded(), operation);
      expect(() => run(s, { type: "removeSetupFund", fundId: "f" })).toThrow("collegati");
      expect(() => run(s, { ...update, fund: { ...fund, role: "riserva" } })).toThrow("perimetro");
      expect(run(s, { ...update, fund: { ...fund, name: "Nuovo nome" } }).funds[0]?.name).toBe(
        "Nuovo nome",
      );
    }
  });
  it("applica i comandi una sola volta e soltanto nella bozza", () => {
    const s = funded(),
      command = { id: "edit", workspaceId: s.id, expectedVersion: s.version, operation: update };
    const after = applyFinanceCommand(s, command, "owner", date);
    expect(applyFinanceCommand(after, command, "owner", date)).toEqual(after);
    const complete = run(after, { type: "completeSetup" });
    expect(() => run(complete, update)).toThrow("già completata");
    expect(() => run(complete, { type: "removeSetupFund", fundId: "f" })).toThrow("già completata");
  });
});
