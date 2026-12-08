import { describe, expect, it } from "vitest";
import {
  applyFinanceCommand,
  createWorkspace,
  persistentAvailability,
  accountBalanceCents,
  type PersistentWorkspace,
  type FinanceCommand,
} from "./persistence";
const date = "2026-12-02";
const account = {
  id: "mps",
  name: "MPS",
  short: "M",
  color: "mps" as const,
  currency: "EUR" as const,
  role: "operativo" as const,
  access: "immediata" as const,
  openingDate: date,
  openingBalanceCents: 10000,
};
const run = (s: PersistentWorkspace, op: FinanceCommand["operation"], id = `c-${s.version}`) =>
  applyFinanceCommand(
    s,
    { id, workspaceId: s.id, expectedVersion: s.version, operation: op },
    "owner",
    date,
  );
const fresh = () => {
  const s = createWorkspace({ id: "space", ownerId: "owner", startDate: date });
  return run(s, { type: "createAccount", account });
};
describe("Conti durante la configurazione", () => {
  it("modifica saldo, nome, colore e accessibilità mantenendo l’identificativo", () => {
    const s = fresh();
    const changed = run(s, {
      type: "updateSetupAccount",
      account: {
        ...account,
        name: "MPS famiglia",
        short: "MF",
        color: "n26",
        access: "differita",
        openingBalanceCents: 12050,
      },
    });
    expect(changed.accounts[0]).toMatchObject({
      id: "mps",
      name: "MPS famiglia",
      color: "n26",
      access: "differita",
    });
    expect(accountBalanceCents(changed, "mps")).toBe(12050);
    expect(s.accounts[0]?.openingBalanceCents).toBe(10000);
  });
  it("archivia il conto senza cancellarlo, escludendolo dai totali e dalle operazioni future", () => {
    const s = fresh();
    const next = run(s, { type: "removeSetupAccount", accountId: "mps" });
    expect(next.accounts[0]?.archived).toBe(true);
    expect(persistentAvailability(next, date).netWorthCents).toBe(0);
    expect(() => accountBalanceCents(next, "mps")).toThrow("non trovato");
    expect(() => run(next, { type: "completeSetup" })).toThrow("almeno un conto");
    expect(() => run(next, { type: "updateSetupAccount", account })).toThrow("non trovato");
    expect(s.accounts[0]?.archived).toBe(false);
  });
  it("protegge i fondi anche se non sono collegati a un singolo conto", () => {
    let s = run(fresh(), {
      type: "createFund",
      fund: { id: "gas", name: "Gas", role: "operativo", targetCents: 8000, targetDate: null },
    });
    s = run(s, {
      type: "allocateOpening",
      entry: { id: "entry", fundId: "gas", amountCents: 8000, date, kind: "opening" },
    });
    expect(() =>
      run(s, { type: "updateSetupAccount", account: { ...account, openingBalanceCents: 7999 } }),
    ).toThrow("copertura");
    expect(() => run(s, { type: "removeSetupAccount", accountId: "mps" })).toThrow("copertura");
    expect(() =>
      run(s, { type: "updateSetupAccount", account: { ...account, role: "riserva" } }),
    ).toThrow("copertura");
  });
  it("non rimuove un conto con una ricorrenza o una rata residua", () => {
    let s = run(fresh(), {
      type: "createRecurring",
      rule: {
        id: "rule",
        description: "Spesa",
        amountCents: 1000,
        accountId: "mps",
        fundId: null,
        firstDate: date,
        frequency: "monthly",
      },
    });
    expect(() => run(s, { type: "removeSetupAccount", accountId: "mps" })).toThrow(
      "rate o ricorrenze",
    );
    s = run(fresh(), {
      type: "createLiability",
      liability: {
        id: "debt",
        provider: "K",
        description: "K",
        installments: [
          { id: "rate", amountCents: 1000, dueDate: date, accountId: "mps", fundId: null },
        ],
      },
    });
    expect(() => run(s, { type: "removeSetupAccount", accountId: "mps" })).toThrow(
      "rate o ricorrenze",
    );
  });
  it("non cambia perimetro se il fondo di una scadenza diventerebbe incompatibile", () => {
    let s = run(fresh(), {
      type: "createFund",
      fund: { id: "gas", name: "Gas", role: "operativo", targetCents: 1000, targetDate: null },
    });
    s = run(s, {
      type: "createRecurring",
      rule: {
        id: "rule",
        description: "Gas",
        amountCents: 1000,
        accountId: "mps",
        fundId: "gas",
        firstDate: date,
        frequency: "monthly",
      },
    });
    expect(() =>
      run(s, { type: "updateSetupAccount", account: { ...account, role: "riserva" } }),
    ).toThrow("stesso perimetro");
  });
  it("permette di migliorare una bozza già scoperta senza peggiorare gli impegni", () => {
    let s = run(fresh(), {
      type: "createLiability",
      liability: {
        id: "debt",
        provider: "K",
        description: "K",
        installments: [
          { id: "rate", amountCents: 20000, dueDate: date, accountId: "mps", fundId: null },
        ],
      },
    });
    s = run(s, { type: "updateSetupAccount", account: { ...account, openingBalanceCents: 15000 } });
    expect(persistentAvailability(s, date).operatingFreeCents).toBe(-5000);
    expect(() =>
      run(s, { type: "updateSetupAccount", account: { ...account, openingBalanceCents: 14000 } }),
    ).toThrow("copertura");
    s = run(s, {
      type: "updateSetupAccount",
      account: { ...account, openingBalanceCents: 15000, name: "Corretto" },
    });
    expect(s.accounts[0]?.name).toBe("Corretto");
  });
  it("applica una modifica o una rimozione una sola volta e rifiuta versioni superate", () => {
    const s = fresh(),
      op = { type: "updateSetupAccount" as const, account: { ...account, name: "Nuovo" } };
    const c = { id: "update", workspaceId: s.id, expectedVersion: s.version, operation: op };
    const next = applyFinanceCommand(s, c, "owner", date);
    expect(applyFinanceCommand(next, c, "owner", date)).toEqual(next);
    expect(() => applyFinanceCommand(next, { ...c, id: "another" }, "owner", date)).toThrow(
      "altro dispositivo",
    );
    const removal = {
      id: "remove",
      workspaceId: next.id,
      expectedVersion: next.version,
      operation: { type: "removeSetupAccount" as const, accountId: "mps" },
    };
    const removed = applyFinanceCommand(next, removal, "owner", date);
    expect(applyFinanceCommand(removed, removal, "owner", date)).toEqual(removed);
  });
  it("non espone l’archiviazione al payload e mantiene i comandi limitati alla bozza", () => {
    const s = fresh();
    expect(() =>
      applyFinanceCommand(
        s,
        {
          id: "bad",
          workspaceId: s.id,
          expectedVersion: s.version,
          operation: { type: "updateSetupAccount", account: { ...account, archived: true } },
        },
        "owner",
        date,
      ),
    ).toThrow();
    const done = run(s, { type: "completeSetup" });
    expect(() => run(done, { type: "updateSetupAccount", account })).toThrow("già completata");
    expect(() => run(done, { type: "removeSetupAccount", accountId: "mps" })).toThrow(
      "già completata",
    );
  });
  it("continua a funzionare dopo aver rimosso un conto dalla bozza", () => {
    let s = run(fresh(), {
      type: "createAccount",
      account: { ...account, id: "other", name: "Altro" },
    });
    s = run(s, { type: "removeSetupAccount", accountId: "mps" });
    s = run(s, { type: "completeSetup" });
    s = run(s, { type: "reconcile", accountId: "other", observedCents: 9900, reason: "Controllo" });
    expect(persistentAvailability(s, date).netWorthCents).toBe(9900);
  });
});
