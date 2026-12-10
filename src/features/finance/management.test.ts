import { describe, expect, it } from "vitest";
import {
  accountBalanceCents,
  applyFinanceCommand,
  createWorkspace,
  persistentAvailability,
  persistentFundBalanceCents,
  recurringDates,
  type FinanceCommand,
  type PersistentWorkspace,
} from "./persistence";
const today = "2026-12-10";
let sequence = 0;
const run = (s: PersistentWorkspace, operation: FinanceCommand["operation"]) =>
  applyFinanceCommand(
    s,
    { id: `m-${++sequence}`, workspaceId: s.id, expectedVersion: s.version, operation },
    "owner",
    today,
  );
const account = {
  id: "bank",
  name: "Banca",
  short: "B",
  color: "mps" as const,
  currency: "EUR" as const,
  role: "operativo" as const,
  access: "immediata" as const,
  openingDate: "2026-12-01",
  openingBalanceCents: 1000000,
};
const fund = {
  id: "fund",
  name: "Abbonamenti",
  role: "operativo" as const,
  targetCents: 50000,
  targetDate: null,
};
const loan = {
  id: "loan",
  provider: "Klarna",
  description: "Computer",
  installments: [
    { id: "paid", accountId: "bank", fundId: null, dueDate: today, amountCents: 1000 },
    { id: "future", accountId: "bank", fundId: null, dueDate: "2027-01-10", amountCents: 1000 },
  ],
};
const rule = {
  id: "rule",
  description: "Streaming",
  amountCents: 1500,
  accountId: "bank",
  cardId: null,
  fundId: null,
  firstDate: today,
  frequency: "monthly" as const,
};
const expense = {
  id: "payment",
  accountId: "bank",
  destinationId: null,
  kind: "expense" as const,
  amountCents: 1000,
  date: today,
  description: "Pagamento rata",
  fundId: null,
  installmentId: "paid",
  recurringId: null,
  occurrenceDate: null,
};
function setup(complete = true) {
  let s = run(createWorkspace({ id: "space", ownerId: "owner", startDate: account.openingDate }), {
    type: "createAccount",
    account,
  });
  s = run(s, { type: "createFund", fund });
  s = run(s, { type: "createLiability", liability: loan });
  s = run(s, { type: "createRecurring", rule });
  return complete ? run(s, { type: "completeSetup" }) : s;
}
describe("Gestione dopo la configurazione", () => {
  it("aggiunge conti e salvadanai oggi, senza riscrivere aperture e ledger", () => {
    let s = setup();
    s = run(s, {
      type: "addAccount",
      account: {
        ...account,
        id: "cash",
        name: "Contanti",
        openingDate: today,
        openingBalanceCents: 10000,
      },
    });
    expect(s.accounts[1]?.openingDate).toBe(today);
    expect(() => run(s, { type: "addAccount", account: { ...account, id: "backdated" } })).toThrow(
      "data di inserimento",
    );
    s = run(s, { type: "addFund", fund: { ...fund, id: "vacation" }, initialAmountCents: 5000 });
    expect(s.openingEntries).toEqual([]);
    expect(s.fundEntries[0]).toMatchObject({ date: today, amountCents: 5000, kind: "allocation" });
    const ledger = structuredClone(s.fundEntries);
    s = run(s, {
      type: "editFund",
      fund: { ...fund, id: "vacation", name: "Vacanze", targetCents: 70000 },
    });
    expect(s.fundEntries).toEqual(ledger);
    expect(persistentFundBalanceCents(s, "vacation")).toBe(5000);
    expect(accountBalanceCents(s, "bank")).toBe(1000000);
    expect(() => run(s, { type: "editFund", fund: { ...fund, role: "riserva" } })).toThrow(
      "gruppo",
    );
    s = run(s, {
      type: "editAccount",
      account: { ...account, name: "Banca nuova", color: "#123456" },
    });
    expect(s.accounts[0]?.name).toBe("Banca nuova");
    expect(s.accounts[0]?.openingBalanceCents).toBe(account.openingBalanceCents);
    for (const patch of [
      { openingBalanceCents: 2 },
      { openingDate: today },
      { role: "riserva" as const },
    ])
      expect(() => run(s, { type: "editAccount", account: { ...account, ...patch } })).toThrow(
        "non possono essere riscritti",
      );
  });
  it("modifica solo le rate prive di pagamenti, mantenendo movimenti e verifiche", () => {
    let s = run(setup(), { type: "recordMovement", movement: expense });
    s = run(s, {
      type: "reconcile",
      accountId: "bank",
      observedCents: 999000,
      reason: "Verifica banca",
    });
    const movements = structuredClone(s.movements),
      snapshots = structuredClone(s.snapshots);
    s = run(s, {
      type: "editLiability",
      liability: {
        ...loan,
        installments: [loan.installments[0]!, { ...loan.installments[1]!, amountCents: 2000 }],
      },
    });
    expect(s.movements).toEqual(movements);
    expect(s.snapshots).toEqual(snapshots);
    expect(persistentAvailability(s, today).installmentDebtCents).toBe(2000);
    expect(() =>
      run(s, {
        type: "editLiability",
        liability: {
          ...loan,
          installments: [{ ...loan.installments[0]!, amountCents: 1 }, loan.installments[1]!],
        },
      }),
    ).toThrow("pagamenti registrati");
    expect(() =>
      run(s, {
        type: "editLiability",
        liability: { ...loan, installments: [loan.installments[1]!] },
      }),
    ).toThrow("pagamenti registrati");
    expect(() => run(s, { type: "archiveLiability", liabilityId: loan.id })).toThrow(
      "pagamenti nello storico",
    );
    expect(accountBalanceCents(s, "bank")).toBe(999000);
  });
  it("crea nuove versioni delle ricorrenze e conserva scadenze e pagamenti precedenti", () => {
    let s = run(setup(), {
      type: "recordMovement",
      movement: {
        ...expense,
        installmentId: null,
        recurringId: rule.id,
        occurrenceDate: today,
        amountCents: rule.amountCents,
      },
    });
    const payments = structuredClone(s.movements);
    const revised = { ...rule, id: "revision", amountCents: 2500, firstDate: "2027-01-10" };
    s = run(s, { type: "reviseRecurring", previousId: rule.id, rule: revised });
    expect(s.recurringRules[0]).toMatchObject({ ...rule, endedOn: today });
    expect(s.recurringRules[1]).toMatchObject({ ...revised, replacesId: rule.id });
    expect(s.movements).toEqual(payments);
    expect(
      recurringDates(
        rule.firstDate,
        "2027-01-01",
        "2027-02-28",
        "monthly",
        s.recurringRules[0]?.endedOn,
      ),
    ).toEqual([]);
    expect(() =>
      run(s, {
        type: "reviseRecurring",
        previousId: revised.id,
        rule: { ...revised, id: "bad", firstDate: today },
      }),
    ).toThrow("da domani");
    s = run(s, { type: "stopRecurring", recurringId: revised.id });
    expect(s.recurringRules[1]?.endedOn).toBe(today);
    expect(s.movements).toEqual(payments);
    expect(persistentAvailability(s, "2027-01-01").operatingFreeCents).toBe(996500);
  });
  it("rifiuta impegni scoperti e non modifica lo stato se una revisione fallisce", () => {
    const s = setup(),
      original = structuredClone(s);
    expect(() =>
      run(s, { type: "addFund", fund: { ...fund, id: "too-much" }, initialAmountCents: 2000000 }),
    ).toThrow("copertura");
    expect(() =>
      run(s, {
        type: "reviseRecurring",
        previousId: rule.id,
        rule: { ...rule, id: "too-much", firstDate: "2026-12-11", amountCents: 2000000 },
      }),
    ).toThrow("copertura");
    expect(s).toEqual(original);
    expect(() =>
      run(setup(false), {
        type: "addAccount",
        account: { ...account, id: "new", openingDate: today },
      }),
    ).toThrow("Completa prima");
    expect(() => run(s, { type: "updateSetupAccount", account })).toThrow("già completata");
  });
});

it("permette correzioni migliorative quando il libero è già negativo, senza peggiorarlo", () => {
  let s = run(setup(false), {
    type: "createRecurring",
    rule: {
      ...rule,
      id: "rolling",
      firstDate: "2027-01-20",
      amountCents: 1000000,
      frequency: "yearly",
    },
  });
  s = run(s, { type: "completeSetup" });
  const at = (operation: FinanceCommand["operation"]) =>
    applyFinanceCommand(
      s,
      { id: `at-${++sequence}`, workspaceId: s.id, expectedVersion: s.version, operation },
      "owner",
      "2027-01-01",
    );
  expect(persistentAvailability(s, "2027-01-01").operatingFreeCents).toBeLessThan(0);
  const before = persistentAvailability(s, "2027-01-01").operatingFreeCents;
  const corrected = at({
    type: "editLiability",
    liability: {
      ...loan,
      installments: [loan.installments[0]!, { ...loan.installments[1]!, amountCents: 500 }],
    },
  });
  expect(persistentAvailability(corrected, "2027-01-01").operatingFreeCents).toBe(before + 500);
  expect(() =>
    at({
      type: "editLiability",
      liability: {
        ...loan,
        installments: [loan.installments[0]!, { ...loan.installments[1]!, amountCents: 1500 }],
      },
    }),
  ).toThrow("copertura");
});
