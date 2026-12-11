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
const today = "2026-12-10";
let sequence = 0;
function run(s: PersistentWorkspace, operation: FinanceCommand["operation"]) {
  return applyFinanceCommand(
    s,
    { id: `ft-${++sequence}`, workspaceId: s.id, expectedVersion: s.version, operation },
    "owner",
    today,
  );
}
function setup() {
  let s = createWorkspace({ id: "space", ownerId: "owner", startDate: today });
  for (const [id, role, balance] of [
    ["mps", "operativo", 100000],
    ["n26", "operativo", 0],
    ["satispay", "riserva", 20000],
  ] as const)
    s = run(s, {
      type: "createAccount",
      account: {
        id,
        name: id,
        short: id,
        color: "mps",
        currency: "EUR",
        role,
        access: role === "riserva" ? "vincolata" : "immediata",
        openingDate: today,
        openingBalanceCents: balance,
      },
    });
  for (const [id, role] of [
    ["bici", "operativo"],
    ["vacanze", "riserva"],
  ] as const)
    s = run(s, {
      type: "createFund",
      fund: { id, name: id, role, targetCents: 50000, targetDate: null },
      openingEntry: {
        id: `open-${id}`,
        fundId: id,
        date: today,
        amountCents: id === "bici" ? 10000 : 5000,
        kind: "opening",
      },
    });
  return run(s, { type: "completeSetup" });
}
const transfer = {
  type: "transferAndAllocateFund" as const,
  movementId: "move",
  accountId: "mps",
  destinationId: "satispay",
  fundId: "bici",
  amountCents: 6000,
  alreadyAllocatedCents: 6000,
};
const expense = {
  id: "expense",
  accountId: "satispay",
  destinationId: null,
  kind: "expense" as const,
  amountCents: 1000,
  date: today,
  description: "Bici",
  fundId: "bici",
  installmentId: null,
  recurringId: null,
  occurrenceDate: null,
};
describe("Trasferisci e accantona", () => {
  it("sposta parte della copertura senza modificare saldo totale, libero, patrimonio o storico", () => {
    const s = setup(),
      before = persistentAvailability(s, today),
      next = run(s, transfer);
    expect(accountBalanceCents(next, "mps")).toBe(94000);
    expect(accountBalanceCents(next, "satispay")).toBe(26000);
    expect(persistentFundBalanceCents(next, "bici")).toBe(10000);
    expect(persistentFundBalanceCents(next, "bici", "operativo")).toBe(4000);
    expect(persistentFundBalanceCents(next, "bici", "riserva")).toBe(6000);
    expect(persistentAvailability(next, today)).toEqual(before);
    expect(next.openingEntries).toEqual(s.openingEntries);
    expect(next.funds).toEqual(s.funds);
    expect(s.movements).toEqual([]);
    expect(next.movements[0]?.kind).toBe("transfer");
  });
  it("accantona solo la parte nuova, anche su un salvadanaio nato nella riserva", () => {
    const s = setup(),
      before = persistentAvailability(s, today);
    const mixed = run(s, { ...transfer, amountCents: 12000 });
    expect(persistentFundBalanceCents(mixed, "bici")).toBe(16000);
    expect(persistentAvailability(mixed, today).operatingFreeCents).toBe(
      before.operatingFreeCents - 6000,
    );
    expect(persistentAvailability(mixed, today).reserveFreeCents).toBe(before.reserveFreeCents);
    const fresh = run(s, {
      ...transfer,
      fundId: "vacanze",
      alreadyAllocatedCents: 0,
      amountCents: 5000,
    });
    expect(persistentFundBalanceCents(fresh, "vacanze")).toBe(10000);
    expect(persistentAvailability(fresh, today).operatingFreeCents).toBe(
      before.operatingFreeCents - 5000,
    );
    expect(persistentAvailability(fresh, today).netWorthCents).toBe(before.netWorthCents);
  });
  it("non raddoppia accantonamenti nei trasferimenti dentro lo stesso gruppo", () => {
    const s = setup(),
      next = run(s, { ...transfer, destinationId: "n26" });
    expect(persistentFundBalanceCents(next, "bici")).toBe(10000);
    expect(next.fundEntries).toEqual([]);
    expect(persistentAvailability(next, today)).toEqual(persistentAvailability(s, today));
  });
  it("consuma e ripristina soltanto la copertura del gruppo che paga", () => {
    let s = run(setup(), transfer);
    s = run(s, { type: "recordMovement", movement: expense });
    expect(persistentFundBalanceCents(s, "bici", "riserva")).toBe(5000);
    expect(persistentFundBalanceCents(s, "bici", "operativo")).toBe(4000);
    expect(() =>
      run(s, {
        type: "recordMovement",
        movement: { ...expense, id: "too-much", amountCents: 5500 },
      }),
    ).toThrow("Saldo fondo insufficiente");
    s = run(s, {
      type: "correctMovement",
      movementId: expense.id,
      reason: "Errore",
      replacement: null,
    });
    expect(persistentFundBalanceCents(s, "bici", "riserva")).toBe(6000);
    expect(persistentFundBalanceCents(s, "bici", "operativo")).toBe(4000);
    const undone = run(s, {
      type: "correctMovement",
      movementId: "move",
      reason: "Trasferimento errato",
      replacement: null,
    });
    expect(persistentFundBalanceCents(undone, "bici", "riserva")).toBe(0);
    expect(persistentFundBalanceCents(undone, "bici", "operativo")).toBe(10000);
    expect(accountBalanceCents(undone, "mps")).toBe(100000);
  });
  it("blocca storni se la copertura è stata usata o il trasferimento è riconciliato", () => {
    const moved = run(setup(), transfer),
      paid = run(moved, { type: "recordMovement", movement: expense });
    expect(() =>
      run(paid, {
        type: "correctMovement",
        movementId: "move",
        reason: "Errore",
        replacement: null,
      }),
    ).toThrow("insufficiente");
    const verified = run(moved, {
      type: "reconcile",
      accountId: "satispay",
      observedCents: 26000,
      reason: "Verifica",
    });
    expect(() =>
      run(verified, {
        type: "correctMovement",
        movementId: "move",
        reason: "Errore",
        replacement: null,
      }),
    ).toThrow("riconciliato");
  });
  it("valida quota, saldi, identità, versione e protegge le altre coperture senza scritture parziali", () => {
    const s = setup(),
      original = structuredClone(s);
    for (const patch of [
      { alreadyAllocatedCents: 7000 },
      { amountCents: 20000, alreadyAllocatedCents: 20000 },
      { amountCents: 100001, alreadyAllocatedCents: 0 },
      { accountId: "satispay", destinationId: "satispay" },
      { fundId: "missing" },
    ])
      expect(() => run(s, { ...transfer, ...patch })).toThrow();
    const command = {
      id: "repeat",
      workspaceId: s.id,
      expectedVersion: s.version,
      operation: transfer,
    };
    const next = applyFinanceCommand(s, command, "owner", today);
    expect(applyFinanceCommand(next, command, "owner", today)).toEqual(next);
    expect(() => applyFinanceCommand(s, command, "intruder", today)).toThrow("accessibile");
    expect(() => applyFinanceCommand(next, { ...command, id: "stale" }, "owner", today)).toThrow(
      "altro dispositivo",
    );
    expect(s).toEqual(original);
    const earmarked = {
      ...s,
      liabilities: [
        {
          id: "l",
          provider: "Test",
          description: "Rata",
          installments: [
            { id: "i", accountId: "mps", fundId: "bici", dueDate: today, amountCents: 10000 },
          ],
        },
      ],
      accounts: s.accounts.map((a) => (a.id === "mps" ? { ...a, openingBalanceCents: 10000 } : a)),
    };
    expect(() => run(earmarked, transfer)).toThrow("copertura");
  });
  it("mantiene quote automatiche nel gruppo originale e permette di liberare soltanto la quota del gruppo scelto", () => {
    let s = run(setup(), {
      type: "setFundContribution",
      fundId: "bici",
      plan: { id: "plan", amountCents: 2000, frequency: "weekly", firstDate: today },
    });
    expect(persistentFundBalanceCents(s, "bici", "operativo")).toBe(12000);
    s = run(s, transfer);
    expect(persistentFundBalanceCents(s, "bici")).toBe(12000);
    expect(s.fundContributionRules[0]?.throughDate).toBe(today);
    s = run(s, {
      type: "allocateFund",
      fundId: "bici",
      role: "riserva",
      amountCents: -1000,
      date: today,
    });
    expect(persistentFundBalanceCents(s, "bici", "riserva")).toBe(5000);
    expect(() =>
      run(s, {
        type: "allocateFund",
        fundId: "bici",
        role: "riserva",
        amountCents: -5500,
        date: today,
      }),
    ).toThrow("insufficiente");
  });
});

it("permette il rientro della copertura dalla riserva e limita le carte alla quota operativa", () => {
  let s = run(setup(), {
    ...transfer,
    accountId: "satispay",
    destinationId: "mps",
    fundId: "vacanze",
    amountCents: 3000,
    alreadyAllocatedCents: 3000,
  });
  expect(persistentFundBalanceCents(s, "vacanze", "riserva")).toBe(2000);
  expect(persistentFundBalanceCents(s, "vacanze", "operativo")).toBe(3000);
  s = run(s, {
    type: "saveCreditCard",
    card: {
      id: "card",
      name: "Carta",
      accountId: "mps",
      closingDay: 31,
      paymentDay: 15,
      active: true,
    },
    openingDebt: null,
  });
  const purchase = {
    id: "purchase",
    cardId: "card",
    date: today,
    description: "Viaggio",
    fundId: "vacanze",
    amountCents: 3000,
    recurringId: null,
    occurrenceDate: null,
  };
  expect(() =>
    run(s, { type: "recordCardPurchase", purchase: { ...purchase, amountCents: 4000 } }),
  ).toThrow("insufficiente");
  const before = persistentAvailability(s, today);
  s = run(s, { type: "recordCardPurchase", purchase });
  expect(persistentFundBalanceCents(s, "vacanze", "operativo")).toBe(0);
  expect(persistentFundBalanceCents(s, "vacanze", "riserva")).toBe(2000);
  expect(persistentAvailability(s, today).operatingFreeCents).toBe(before.operatingFreeCents);
  s = run(s, { type: "voidCardPurchase", purchaseId: "purchase", reason: "Errore" });
  expect(persistentFundBalanceCents(s, "vacanze", "operativo")).toBe(3000);
  expect(persistentFundBalanceCents(s, "vacanze", "riserva")).toBe(2000);
});

it("non usa la quota in riserva per coprire un impegno sul conto operativo", () => {
  const s = run(setup(), transfer);
  const before = persistentAvailability(s, today);
  const next = run(s, {
    type: "addRecurring",
    rule: {
      id: "rule",
      description: "Abbonamento",
      amountCents: 5000,
      accountId: "mps",
      fundId: "bici",
      firstDate: today,
      frequency: "monthly",
      cardId: null,
    },
  });
  // 4,000 cents remain on the operating side; the other 6,000 cannot cover this bill.
  expect(persistentAvailability(next, today).operatingFreeCents).toBe(
    before.operatingFreeCents - 1000,
  );
  expect(persistentAvailability(next, today).reserveFreeCents).toBe(before.reserveFreeCents);
});
