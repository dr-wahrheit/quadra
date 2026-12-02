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
const today = "2026-12-01";
const run = (
  s: PersistentWorkspace,
  operation: FinanceCommand["operation"],
  id = `command-${s.version}`,
) =>
  applyFinanceCommand(
    s,
    { id, workspaceId: s.id, expectedVersion: s.version, operation },
    "owner",
    today,
  );
function setup() {
  let s = createWorkspace({ id: "space", ownerId: "owner", startDate: today });
  for (const id of ["mps", "n26"] as const)
    s = run(s, {
      type: "createAccount",
      account: {
        id,
        name: id,
        short: id,
        color: id,
        currency: "EUR",
        role: "operativo",
        access: "immediata",
        openingDate: today,
        openingBalanceCents: 10000,
      },
    });
  return s;
}
const movement = (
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
function fund(s: PersistentWorkspace) {
  s = run(s, {
    type: "createFund",
    fund: { id: "gas", name: "Gas", role: "operativo", targetCents: 10000, targetDate: null },
  });
  return run(s, {
    type: "allocateOpening",
    entry: { id: "opening", fundId: "gas", amountCents: 5000, date: today, kind: "opening" },
  });
}
describe("Operazioni finanziarie persistenti", () => {
  it("registra spesa e utilizzo fondo insieme, senza mutare l’originale o il libero", () => {
    let s = fund(setup());
    s = run(s, { type: "completeSetup" });
    const before = persistentAvailability(s, today);
    const next = run(s, { type: "recordMovement", movement: movement({ fundId: "gas" }) });
    expect(accountBalanceCents(next, "mps")).toBe(9000);
    expect(persistentFundBalanceCents(next, "gas")).toBe(4000);
    expect(next.fundEntries).toEqual([
      {
        id: "expense:fund",
        fundId: "gas",
        movementId: "expense",
        date: today,
        amountCents: -1000,
        kind: "use",
      },
    ]);
    expect(persistentAvailability(next, today).operatingFreeCents).toBe(before.operatingFreeCents);
    expect(s.movements).toEqual([]);
    expect(s.fundEntries).toEqual([]);
  });
  it("mantiene invariato il patrimonio per un trasferimento e considera il conto destinatario", () => {
    let s = run(setup(), { type: "completeSetup" });
    const before = persistentAvailability(s, today);
    s = run(s, {
      type: "recordMovement",
      movement: movement({ kind: "transfer", destinationId: "n26" }),
    });
    expect(accountBalanceCents(s, "mps")).toBe(9000);
    expect(accountBalanceCents(s, "n26")).toBe(11000);
    expect(persistentAvailability(s, today)).toEqual(before);
  });
  it("sostituisce l’impegno della rata con il pagamento senza doppia sottrazione", () => {
    let s = setup();
    s = run(s, {
      type: "createLiability",
      liability: {
        id: "klarna",
        provider: "Klarna",
        description: "Acquisto",
        installments: [
          { id: "rate1", dueDate: "2026-12-02", amountCents: 1000, accountId: "mps", fundId: null },
        ],
      },
    });
    s = run(s, { type: "completeSetup" });
    const before = persistentAvailability(s, today);
    const next = run(s, { type: "recordMovement", movement: movement({ installmentId: "rate1" }) });
    expect(persistentAvailability(next, today).debtCents).toBe(0);
    expect(persistentAvailability(next, today).operatingFreeCents).toBe(before.operatingFreeCents);
    expect(persistentAvailability(next, today).netWorthCents).toBe(before.netWorthCents);
    expect(() =>
      run(next, {
        type: "recordMovement",
        movement: movement({ id: "again", installmentId: "rate1" }),
      }),
    ).toThrow("già pagata");
  });
  it("sostituisce una ricorrenza anche se l’importo effettivo è diverso", () => {
    let s = setup();
    s = run(s, {
      type: "createRecurring",
      rule: {
        id: "stream",
        description: "Streaming",
        amountCents: 1299,
        accountId: "mps",
        fundId: null,
        firstDate: "2026-12-05",
        frequency: "monthly",
      },
    });
    s = run(s, { type: "completeSetup" });
    expect(persistentAvailability(s, today).operatingFreeCents).toBe(18701);
    const next = run(s, {
      type: "recordMovement",
      movement: movement({
        amountCents: 1500,
        recurringId: "stream",
        occurrenceDate: "2026-12-05",
      }),
    });
    expect(persistentAvailability(next, today).operatingFreeCents).toBe(18500);
    expect(() =>
      run(next, {
        type: "recordMovement",
        movement: movement({ id: "again", recurringId: "stream", occurrenceDate: "2026-12-05" }),
      }),
    ).toThrow("già pagata");
    expect(() =>
      run(s, {
        type: "recordMovement",
        movement: movement({ recurringId: "stream", occurrenceDate: "2026-12-06" }),
      }),
    ).toThrow("non corrispondente");
  });
  it("limita la finestra a 30 giorni inclusivi e ripristina il giorno 31 dopo febbraio", () => {
    expect(recurringDates("2027-01-31", "2027-01-01", "2027-03-31")).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
    let s = setup();
    for (const [id, date] of [
      ["inside", "2026-12-30"],
      ["outside", "2026-12-31"],
    ])
      s = run(s, {
        type: "createRecurring",
        rule: {
          id: id!,
          description: "Spesa",
          amountCents: 1000,
          accountId: "mps",
          fundId: null,
          firstDate: date!,
          frequency: "monthly",
        },
      });
    expect(persistentAvailability(s, today).operatingFreeCents).toBe(19000);
  });
  it("non riutilizza la copertura di un fondo condiviso da più impegni", () => {
    let s = fund(setup());
    for (const id of ["one", "two"])
      s = run(s, {
        type: "createRecurring",
        rule: {
          id,
          description: id,
          amountCents: 4000,
          accountId: "mps",
          fundId: "gas",
          firstDate: "2026-12-05",
          frequency: "monthly",
        },
      });
    expect(persistentAvailability(s, today).operatingFreeCents).toBe(12000);
  });
  it("rifiuta le spese che consumano gli impegni e non lascia utilizzi parziali", () => {
    const s = run(fund(setup()), { type: "completeSetup" });
    expect(() =>
      run(s, { type: "recordMovement", movement: movement({ fundId: "gas", amountCents: 6000 }) }),
    ).toThrow("fondo insufficiente");
    expect(() =>
      run(s, { type: "recordMovement", movement: movement({ amountCents: 11000 }) }),
    ).toThrow("conto insufficiente");
    const transfer = run(s, {
      type: "recordMovement",
      movement: movement({
        kind: "transfer",
        destinationId: "mps",
        accountId: "n26",
        amountCents: 10000,
      }),
    });
    expect(() =>
      run(transfer, {
        type: "recordMovement",
        movement: movement({ id: "too-much", amountCents: 16000 }),
      }),
    ).toThrow("senza copertura");
    expect(s.movements).toEqual([]);
    expect(s.fundEntries).toEqual([]);
  });
  it("blocca duplicati, versioni superate e accessi estranei anche sui movimenti", () => {
    const s = run(setup(), { type: "completeSetup" });
    const c = {
      id: "record",
      workspaceId: s.id,
      expectedVersion: s.version,
      operation: { type: "recordMovement" as const, movement: movement() },
    };
    const next = applyFinanceCommand(s, c, "owner", today);
    expect(applyFinanceCommand(next, c, "owner", today)).toEqual(next);
    expect(() => applyFinanceCommand(next, c, "stranger", today)).toThrow("accessibile");
    expect(() => applyFinanceCommand(next, { ...c, id: "new" }, "owner", today)).toThrow(
      "altro dispositivo",
    );
    expect(() => run(next, { type: "recordMovement", movement: movement() })).toThrow(
      "già presente",
    );
  });
  it("valida fase, date, riferimenti e unicità delle rate", () => {
    const s = setup();
    expect(() => run(s, { type: "recordMovement", movement: movement() })).toThrow(
      "Completa prima",
    );
    expect(() =>
      run(s, {
        type: "createLiability",
        liability: {
          id: "bad",
          provider: "K",
          description: "K",
          installments: [
            { id: "dup", dueDate: today, amountCents: 1000, accountId: "mps", fundId: null },
            { id: "dup", dueDate: today, amountCents: 1000, accountId: "mps", fundId: null },
          ],
        },
      }),
    ).toThrow("Rata già presente");
    const complete = run(s, { type: "completeSetup" });
    for (const patch of [{ date: "2026-12-02" }, { date: "2026-11-30" }])
      expect(() => run(complete, { type: "recordMovement", movement: movement(patch) })).toThrow(
        "fuori periodo",
      );
    expect(() =>
      run(complete, {
        type: "recordMovement",
        movement: movement({ kind: "income", fundId: "gas" }),
      }),
    ).toThrow();
    expect(() =>
      run(complete, { type: "recordMovement", movement: movement({ accountId: "missing" }) }),
    ).toThrow("non trovato");
  });
  it("paga una rata coperta dal fondo senza perdere due volte la copertura", () => {
    let s = fund(setup());
    s = run(s, {
      type: "createLiability",
      liability: {
        id: "loan",
        provider: "K",
        description: "Acquisto",
        installments: [
          { id: "funded", dueDate: today, amountCents: 1000, accountId: "mps", fundId: "gas" },
        ],
      },
    });
    s = run(s, { type: "completeSetup" });
    const before = persistentAvailability(s, today);
    const next = run(s, {
      type: "recordMovement",
      movement: movement({ fundId: "gas", installmentId: "funded" }),
    });
    expect(persistentAvailability(next, today).netWorthCents).toBe(before.netWorthCents);
    expect(persistentAvailability(next, today).operatingFreeCents).toBe(before.operatingFreeCents);
    expect(persistentFundBalanceCents(next, "gas")).toBe(4000);
  });
  it("protegge il denaro destinato alle ricorrenze dalle spese non collegate", () => {
    let s = setup();
    s = run(s, {
      type: "createRecurring",
      rule: {
        id: "rent",
        description: "Affitto",
        amountCents: 15000,
        accountId: "mps",
        fundId: null,
        firstDate: today,
        frequency: "monthly",
      },
    });
    s = run(s, { type: "completeSetup" });
    expect(() =>
      run(s, { type: "recordMovement", movement: movement({ amountCents: 6000 }) }),
    ).toThrow("senza copertura");
    expect(s.movements).toEqual([]);
  });
  it("registra un’entrata aumentando patrimonio e libero dello stesso importo", () => {
    const s = run(setup(), { type: "completeSetup" });
    const before = persistentAvailability(s, today);
    const next = run(s, { type: "recordMovement", movement: movement({ kind: "income" }) });
    expect(persistentAvailability(next, today).netWorthCents).toBe(before.netWorthCents + 1000);
    expect(persistentAvailability(next, today).operatingFreeCents).toBe(
      before.operatingFreeCents + 1000,
    );
  });
});
