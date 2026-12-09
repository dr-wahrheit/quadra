import { describe, expect, it } from "vitest";
import {
  accountBalanceCents,
  applyFinanceCommand,
  createWorkspace,
  fundContributionStatus,
  hasFundContributionsToAccrue,
  nextFundContributionDate,
  persistentAvailability,
  persistentFundBalanceCents,
  workspaceSchema,
  type FinanceCommand,
  type PersistentWorkspace,
} from "./persistence";
let sequence = 0;
function command(s: PersistentWorkspace, operation: FinanceCommand["operation"]) {
  return {
    id: `fund-command-${++sequence}`,
    workspaceId: s.id,
    expectedVersion: s.version,
    operation,
  };
}
function run(s: PersistentWorkspace, operation: FinanceCommand["operation"], today = "2026-12-01") {
  return applyFinanceCommand(s, command(s, operation), "owner", today);
}
function base({
  quota = 3500,
  balance = 10000,
  role = "operativo" as "operativo" | "riserva",
  firstDate = "2026-12-05",
  startDate = "2026-12-01",
  frequency = "monthly" as "monthly" | "weekly",
} = {}) {
  let s = createWorkspace({ id: "w", ownerId: "owner", startDate });
  for (const [id, group, amount] of [
    ["bank", "operativo", balance],
    ["reserve", "riserva", 50000],
  ] as const)
    s = run(
      s,
      {
        type: "createAccount",
        account: {
          id,
          name: id,
          short: id,
          color: "mps",
          currency: "EUR",
          role: group,
          access: "immediata",
          openingDate: startDate,
          openingBalanceCents: amount,
        },
      },
      startDate,
    );
  return run(
    s,
    {
      type: "createFund",
      fund: { id: "gas", name: "Gas", role, targetCents: 0, targetDate: null },
      contributionPlan: { id: "plan", amountCents: quota, frequency, firstDate },
    },
    startDate,
  );
}
describe("Quote automatiche dei salvadanai", () => {
  it("attende la conferma iniziale e conserva scadenza e data effettiva senza spostare soldi", () => {
    const draft = base();
    expect(draft.fundEntries).toEqual([]);
    expect(hasFundContributionsToAccrue(draft, "2026-12-09")).toBe(false);
    const opened = run(draft, { type: "completeSetup" });
    expect(hasFundContributionsToAccrue(opened, "2026-12-09")).toBe(true);
    const c = command(opened, { type: "accrueFundContributions" });
    const saved = applyFinanceCommand(opened, c, "owner", "2026-12-09");
    expect(saved.fundEntries[0]).toMatchObject({
      amountCents: 3500,
      date: "2026-12-09",
      scheduledDate: "2026-12-05",
      contributionRuleId: "plan",
    });
    expect(accountBalanceCents(saved, "bank")).toBe(10000);
    expect(persistentAvailability(saved, "2026-12-09")).toMatchObject({
      operatingFreeCents: 6500,
      netWorthCents: 60000,
    });
    expect(applyFinanceCommand(saved, c, "owner", "2026-12-09")).toEqual(saved);
    const noOp = run(saved, { type: "accrueFundContributions" }, "2026-12-09");
    expect(noOp.version).toBe(saved.version);
    expect(noOp.fundEntries).toHaveLength(1);
    expect(opened.fundEntries).toEqual([]);
  });
  it("lascia scoperta la quota senza usare la riserva e la applica dopo un’entrata", () => {
    let s = run(base({ quota: 15000 }), { type: "completeSetup" });
    s = run(s, { type: "accrueFundContributions" }, "2026-12-09");
    expect(s.fundEntries).toEqual([]);
    expect(fundContributionStatus(s, "2026-12-09")[0]?.pendingCount).toBe(1);
    s = run(
      s,
      {
        type: "recordMovement",
        movement: {
          id: "income",
          accountId: "bank",
          destinationId: null,
          kind: "income",
          amountCents: 10000,
          date: "2026-12-09",
          description: "Entrata",
          fundId: null,
          installmentId: null,
          recurringId: null,
          occurrenceDate: null,
        },
      },
      "2026-12-09",
    );
    expect(persistentFundBalanceCents(s, "gas")).toBe(15000);
    expect(persistentAvailability(s, "2026-12-09").operatingFreeCents).toBe(5000);
    expect(accountBalanceCents(s, "reserve")).toBe(50000);
  });
  it("considera anche il debito carta prima di accantonare", () => {
    let s = base();
    s = run(s, {
      type: "saveCreditCard",
      card: {
        id: "card",
        name: "Visa",
        accountId: "bank",
        closingDay: 31,
        paymentDay: 15,
        active: true,
      },
      openingDebt: { id: "debt", amountCents: 8000, dueDate: "2026-12-15" },
    });
    s = run(s, { type: "completeSetup" });
    s = run(s, { type: "accrueFundContributions" }, "2026-12-09");
    expect(s.fundEntries).toEqual([]);
    expect(persistentAvailability(s, "2026-12-09").operatingFreeCents).toBe(2000);
  });
  it("protegge i prelievi richiesti dalla riserva e riprova dopo l’annullamento", () => {
    let s = run(base({ role: "riserva", quota: 20000 }), { type: "completeSetup" });
    s = run(
      s,
      {
        type: "requestReserveTransfer",
        transferId: "withdraw",
        accountId: "reserve",
        destinationId: "bank",
        amountCents: 40000,
        expectedDate: null,
      },
      "2026-12-04",
    );
    s = run(s, { type: "accrueFundContributions" }, "2026-12-09");
    expect(s.fundEntries).toEqual([]);
    s = run(
      s,
      { type: "advanceReserveTransfer", transferId: "withdraw", action: "cancel" },
      "2026-12-09",
    );
    expect(persistentFundBalanceCents(s, "gas")).toBe(20000);
    expect(persistentAvailability(s, "2026-12-09").operatingFreeCents).toBe(10000);
  });
  it("mantiene il giorno originale a fine mese e recupera le quote arretrate", () => {
    let s = run(
      base({ quota: 1000, startDate: "2027-01-01", firstDate: "2027-01-31" }),
      { type: "completeSetup" },
      "2027-01-01",
    );
    s = run(s, { type: "accrueFundContributions" }, "2027-03-31");
    expect(s.fundEntries.map((e) => e.scheduledDate)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
    expect(s.fundEntries.every((e) => e.date === "2027-03-31")).toBe(true);
    expect(nextFundContributionDate(s.fundContributionRules[0]!)).toBe("2027-04-30");
  });
  it("calcola settimane a cavallo d’anno e tratta le quote in ordine di scadenza", () => {
    let s = base({ quota: 1000, frequency: "weekly", firstDate: "2026-12-28" });
    s = run(s, { type: "completeSetup" });
    s = run(s, { type: "accrueFundContributions" }, "2027-01-05");
    expect(s.fundEntries.map((e) => e.scheduledDate)).toEqual(["2026-12-28", "2027-01-04"]);
  });
  it("limita il recupero a 25 quote per transazione senza perdere o duplicare le successive", () => {
    let s = run(
      base({
        quota: 100,
        balance: 100000,
        frequency: "weekly",
        startDate: "2025-01-01",
        firstDate: "2025-01-01",
      }),
      { type: "completeSetup" },
      "2025-01-01",
    );
    const initial = s.fundEntries.length;
    s = run(s, { type: "accrueFundContributions" }, "2026-12-09");
    expect(s.fundEntries.length - initial).toBe(25);
    let attempts = 0;
    while (hasFundContributionsToAccrue(s, "2026-12-09")) {
      s = run(s, { type: "accrueFundContributions" }, "2026-12-09");
      if (++attempts > 10) throw new Error("Recupero non terminato");
    }
    expect(fundContributionStatus(s, "2026-12-09")[0]?.pendingCount).toBe(0);
    expect(new Set(s.fundEntries.map((e) => e.id)).size).toBe(s.fundEntries.length);
  });
  it("non ripristina automaticamente una quota già rilasciata nello stesso periodo", () => {
    let s = run(base(), { type: "completeSetup" });
    s = run(s, { type: "accrueFundContributions" }, "2026-12-09");
    s = run(
      s,
      { type: "allocateFund", fundId: "gas", amountCents: -3500, date: "2026-12-09" },
      "2026-12-09",
    );
    expect(persistentFundBalanceCents(s, "gas")).toBe(0);
    expect(hasFundContributionsToAccrue(s, "2026-12-09")).toBe(false);
  });
  it("preserva lo storico quando si modifica o disattiva il piano", () => {
    let s = run(base(), { type: "completeSetup" });
    s = run(s, { type: "accrueFundContributions" }, "2026-12-09");
    s = run(
      s,
      {
        type: "setFundContribution",
        fundId: "gas",
        plan: { id: "new-plan", amountCents: 2000, frequency: "weekly", firstDate: "2026-12-10" },
      },
      "2026-12-09",
    );
    expect(s.fundContributionRules[0]?.active).toBe(false);
    expect(s.fundEntries).toHaveLength(1);
    s = run(s, { type: "setFundContribution", fundId: "gas", plan: null }, "2026-12-11");
    expect(fundContributionStatus(s, "2026-12-11")).toEqual([]);
    expect(persistentFundBalanceCents(s, "gas")).toBe(3500);
  });
  it("nega modifiche retroattive, piani di altri fondi e versioni concorrenti", () => {
    let s = run(base(), { type: "completeSetup" });
    expect(() =>
      run(
        s,
        {
          type: "setFundContribution",
          fundId: "gas",
          plan: { id: "retro", amountCents: 100, frequency: "weekly", firstDate: "2026-12-01" },
        },
        "2026-12-09",
      ),
    ).toThrow("data consentita");
    const c = command(s, { type: "accrueFundContributions" });
    s = applyFinanceCommand(s, c, "owner", "2026-12-09");
    expect(() =>
      applyFinanceCommand(s, { ...c, id: "other-device" }, "owner", "2026-12-09"),
    ).toThrow("altro dispositivo");
    expect(() => applyFinanceCommand(s, c, "other", "2026-12-09")).toThrow("accessibile");
  });
  it("legge gli spazi precedenti e disattiva i piani dei fondi archiviati durante il setup", () => {
    const s = base();
    const old = { ...s } as Record<string, unknown>;
    delete old["fundContributionRules"];
    expect(workspaceSchema.parse(old).fundContributionRules).toEqual([]);
    const removed = run(s, { type: "removeSetupFund", fundId: "gas" });
    expect(removed.fundContributionRules[0]?.active).toBe(false);
  });
});
