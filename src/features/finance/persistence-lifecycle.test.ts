import { describe, expect, it } from "vitest";
import {
  accountBalanceCents,
  applyFinanceCommand,
  createWorkspace,
  persistentAvailability,
  persistentFundBalanceCents,
  type FinanceCommand,
  type PersistentWorkspace,
} from "./persistence";
const today = "2026-12-02";
const run = (s: PersistentWorkspace, operation: FinanceCommand["operation"], date = today) =>
  applyFinanceCommand(
    s,
    { id: `cmd-${s.version}`, workspaceId: s.id, expectedVersion: s.version, operation },
    "owner",
    date,
  );
function setup() {
  let s = createWorkspace({ id: "space", ownerId: "owner", startDate: today });
  for (const [id, role] of [
    ["mps", "operativo"],
    ["savings", "riserva"],
  ] as const)
    s = run(s, {
      type: "createAccount",
      account: {
        id,
        name: id,
        short: "M",
        color: "mps",
        currency: "EUR",
        role,
        access: role === "riserva" ? "differita" : "immediata",
        openingDate: today,
        openingBalanceCents: 10000,
      },
    });
  s = run(s, {
    type: "createFund",
    fund: { id: "gas", name: "Gas", role: "operativo", targetCents: 10000, targetDate: null },
  });
  return run(s, { type: "completeSetup" });
}
const expense = (
  patch: Partial<Extract<FinanceCommand["operation"], { type: "recordMovement" }>["movement"]> = {},
) => ({
  id: "expense",
  accountId: "mps",
  destinationId: null,
  kind: "expense" as const,
  amountCents: 1000,
  date: today,
  description: "Spesa",
  fundId: null,
  installmentId: null,
  recurringId: null,
  occurrenceDate: null,
  ...patch,
});
const request = {
  type: "requestReserveTransfer" as const,
  transferId: "withdrawal",
  accountId: "savings",
  destinationId: "mps",
  amountCents: 4000,
  expectedDate: "2026-12-05",
};
describe("Ledger, riconciliazioni, correzioni e prelievi persistenti", () => {
  it("alloca e rilascia senza spostare denaro, senza usare due volte la stessa allocazione", () => {
    const s = setup();
    const op = { type: "allocateFund" as const, fundId: "gas", amountCents: 3000, date: today };
    const c = { id: "allocate", workspaceId: s.id, expectedVersion: s.version, operation: op };
    let next = applyFinanceCommand(s, c, "owner", today);
    expect(persistentAvailability(next, today).operatingFreeCents).toBe(7000);
    expect(accountBalanceCents(next, "mps")).toBe(10000);
    expect(applyFinanceCommand(next, c, "owner", today)).toEqual(next);
    next = run(next, { ...op, amountCents: -1000 });
    expect(persistentFundBalanceCents(next, "gas")).toBe(2000);
    expect(() => run(next, { ...op, amountCents: -2001 })).toThrow("fondo insufficiente");
    expect(() => run(next, { ...op, amountCents: 8001 })).toThrow("copertura");
  });
  it("conserva patrimonio e libero fino alla ricezione del prelievo", () => {
    const s = setup();
    const requested = run(s, request);
    expect(accountBalanceCents(requested, "savings")).toBe(10000);
    expect(persistentAvailability(requested, today)).toMatchObject({
      netWorthCents: 20000,
      operatingFreeCents: 10000,
      reserveFreeCents: 6000,
    });
    const sent = run(requested, {
      type: "advanceReserveTransfer",
      transferId: "withdrawal",
      action: "send",
    });
    expect(accountBalanceCents(sent, "savings")).toBe(6000);
    expect(accountBalanceCents(sent, "mps")).toBe(10000);
    expect(persistentAvailability(sent, today)).toMatchObject({
      netWorthCents: 20000,
      inTransitCents: 4000,
      operatingFreeCents: 10000,
      reserveFreeCents: 6000,
    });
    const op = {
      type: "advanceReserveTransfer" as const,
      transferId: "withdrawal",
      action: "receive" as const,
    };
    const c = { id: "receive", workspaceId: sent.id, expectedVersion: sent.version, operation: op };
    const received = applyFinanceCommand(sent, c, "owner", today);
    expect(persistentAvailability(received, today)).toMatchObject({
      netWorthCents: 20000,
      inTransitCents: 0,
      operatingFreeCents: 14000,
      reserveFreeCents: 6000,
    });
    expect(accountBalanceCents(received, "mps")).toBe(14000);
    expect(applyFinanceCommand(received, c, "owner", today)).toEqual(received);
    expect(() => run(received, op)).toThrow("Transizione");
  });
  it("protegge richieste contemporanee e saldi riconciliati, annulla solo prima dell’invio", () => {
    const requested = run(setup(), request);
    expect(() => run(requested, { ...request, transferId: "second", amountCents: 6001 })).toThrow();
    expect(() =>
      run(requested, {
        type: "recordMovement",
        movement: expense({ accountId: "savings", amountCents: 6001 }),
      }),
    ).toThrow();
    expect(() =>
      run(requested, {
        type: "reconcile",
        accountId: "savings",
        observedCents: 3999,
        reason: "Controllo",
      }),
    ).toThrow();
    const cancelled = run(requested, {
      type: "advanceReserveTransfer",
      transferId: "withdrawal",
      action: "cancel",
    });
    expect(persistentAvailability(cancelled, today).reserveFreeCents).toBe(10000);
    expect(() =>
      run(cancelled, { type: "advanceReserveTransfer", transferId: "withdrawal", action: "send" }),
    ).toThrow("Transizione");
    const sent = run(requested, {
      type: "advanceReserveTransfer",
      transferId: "withdrawal",
      action: "send",
    });
    expect(() =>
      run(sent, { type: "advanceReserveTransfer", transferId: "withdrawal", action: "cancel" }),
    ).toThrow("Transizione");
    expect(() =>
      run(requested, {
        type: "advanceReserveTransfer",
        transferId: "withdrawal",
        action: "receive",
      }),
    ).toThrow("Transizione");
  });
  it("registra snapshot e differenza una volta sola, comprese verifiche senza differenza", () => {
    const s = setup();
    const op = {
      type: "reconcile" as const,
      accountId: "mps",
      observedCents: 9900,
      reason: "Estratto conto",
    };
    const c = { id: "snapshot", workspaceId: s.id, expectedVersion: s.version, operation: op };
    let next = applyFinanceCommand(s, c, "owner", today);
    expect(accountBalanceCents(next, "mps")).toBe(9900);
    expect(next.snapshots[0]).toMatchObject({ registeredCents: 10000, observedCents: 9900 });
    expect(applyFinanceCommand(next, c, "owner", today)).toEqual(next);
    next = run(next, { ...op, observedCents: 9800 });
    expect(accountBalanceCents(next, "mps")).toBe(9800);
    next = run(next, { ...op, observedCents: 9800 });
    expect(accountBalanceCents(next, "mps")).toBe(9800);
    expect(next.snapshots).toHaveLength(3);
    expect(s.snapshots).toEqual([]);
  });
  it("storna una spesa coperta e la sostituisce conservando originale e ledger", () => {
    let s = run(setup(), { type: "allocateFund", fundId: "gas", amountCents: 3000, date: today });
    s = run(s, { type: "recordMovement", movement: expense({ fundId: "gas" }) });
    const corrected = run(s, {
      type: "correctMovement",
      movementId: "expense",
      reason: "Importo errato",
      replacement: expense({ id: "replacement", fundId: "gas", amountCents: 1200 }),
    });
    expect(accountBalanceCents(corrected, "mps")).toBe(8800);
    expect(persistentFundBalanceCents(corrected, "gas")).toBe(1800);
    expect(corrected.movements).toHaveLength(2);
    expect(corrected.fundEntries.map((e) => e.kind)).toEqual([
      "allocation",
      "use",
      "reversal",
      "use",
    ]);
    expect(corrected.corrections[0]).toMatchObject({
      movementId: "expense",
      replacementId: "replacement",
      reason: "Importo errato",
    });
    expect(() =>
      run(corrected, {
        type: "correctMovement",
        movementId: "expense",
        reason: "Ancora",
        replacement: null,
      }),
    ).toThrow("già stornato");
    expect(s.corrections).toEqual([]);
  });
  it("riapre la rata stornata e consente un nuovo pagamento collegato", () => {
    let s = createWorkspace({ id: "space", ownerId: "owner", startDate: today });
    s = run(s, {
      type: "createAccount",
      account: {
        id: "mps",
        name: "MPS",
        short: "M",
        color: "mps",
        currency: "EUR",
        role: "operativo",
        access: "immediata",
        openingDate: today,
        openingBalanceCents: 10000,
      },
    });
    s = run(s, {
      type: "createLiability",
      liability: {
        id: "klarna",
        provider: "K",
        description: "K",
        installments: [
          { id: "rate", amountCents: 1000, accountId: "mps", fundId: null, dueDate: today },
        ],
      },
    });
    s = run(s, { type: "completeSetup" });
    s = run(s, { type: "recordMovement", movement: expense({ installmentId: "rate" }) });
    expect(persistentAvailability(s, today).debtCents).toBe(0);
    s = run(s, {
      type: "correctMovement",
      movementId: "expense",
      reason: "Pagamento non eseguito",
      replacement: null,
    });
    expect(persistentAvailability(s, today).debtCents).toBe(1000);
    s = run(s, {
      type: "recordMovement",
      movement: expense({ id: "paid", installmentId: "rate" }),
    });
    expect(persistentAvailability(s, today).debtCents).toBe(0);
  });
  it("non modifica movimenti già riconciliati e impedisce inserimenti retrodatati", () => {
    let s = run(setup(), { type: "recordMovement", movement: expense() });
    s = run(
      s,
      { type: "reconcile", accountId: "mps", observedCents: 9000, reason: "Verificato" },
      "2026-12-03",
    );
    expect(() =>
      run(
        s,
        { type: "correctMovement", movementId: "expense", reason: "Errore", replacement: null },
        "2026-12-03",
      ),
    ).toThrow("già riconciliato");
    expect(() =>
      run(s, { type: "recordMovement", movement: expense({ id: "late" }) }, "2026-12-03"),
    ).toThrow("precedente");
    const next = run(
      s,
      { type: "recordMovement", movement: expense({ id: "new", date: "2026-12-03" }) },
      "2026-12-03",
    );
    expect(accountBalanceCents(next, "mps")).toBe(8000);
  });
  it("rifiuta sostituzioni non valide senza stornare l’originale e protegge le entrate già spese", () => {
    let s = run(setup(), {
      type: "recordMovement",
      movement: expense({ kind: "income", amountCents: 1000 }),
    });
    s = run(s, { type: "recordMovement", movement: expense({ id: "spent", amountCents: 11000 }) });
    expect(() =>
      run(s, {
        type: "correctMovement",
        movementId: "expense",
        reason: "Errore",
        replacement: null,
      }),
    ).toThrow();
    expect(s.corrections).toEqual([]);
    const other = run(setup(), { type: "recordMovement", movement: expense() });
    expect(() =>
      run(other, {
        type: "correctMovement",
        movementId: "expense",
        reason: "Errore",
        replacement: expense({ id: "bad", amountCents: 50000 }),
      }),
    ).toThrow();
    expect(other.corrections).toEqual([]);
  });
  it("valida perimetro e date del prelievo e isola tutte le nuove operazioni", () => {
    const s = setup();
    expect(() => run(s, { ...request, accountId: "mps", destinationId: "savings" })).toThrow(
      "riserva",
    );
    expect(() => run(s, { ...request, expectedDate: "2026-12-01" })).toThrow("passato");
    const c = { id: "request", workspaceId: s.id, expectedVersion: s.version, operation: request };
    expect(() => applyFinanceCommand(s, c, "other", today)).toThrow("accessibile");
    const next = applyFinanceCommand(s, c, "owner", today);
    expect(() => applyFinanceCommand(next, { ...c, id: "another" }, "owner", today)).toThrow(
      "altro dispositivo",
    );
  });
});
