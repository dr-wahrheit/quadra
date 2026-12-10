import { describe, expect, it } from "vitest";
import {
  accountBalanceCents,
  applyFinanceCommand,
  createWorkspace,
  creditCardCycle,
  creditCardStatements,
  pendingCardPurchases,
  persistentAvailability,
  persistentFundBalanceCents,
  persistentLiquidityCents,
  paymentAccountForecast,
  liabilityBalances,
  topUpPreview,
  workspaceSchema,
  type FinanceCommand,
  type PersistentWorkspace,
} from "./persistence";
let sequence = 0;
function run(s: PersistentWorkspace, operation: FinanceCommand["operation"], today = "2027-01-20") {
  return applyFinanceCommand(
    s,
    { id: `c${++sequence}`, workspaceId: s.id, expectedVersion: s.version, operation },
    "owner",
    today,
  );
}
const card = {
  id: "card",
  name: "Visa",
  accountId: "bank",
  closingDay: 31,
  paymentDay: 15,
  active: true,
};
const rule = {
  id: "topup",
  name: "Satispay",
  accountId: "bank",
  destinationId: "sat",
  targetCents: 20000,
  minimumCents: 500,
  firstDate: "2026-12-07",
  frequency: "weekly" as const,
  active: true,
};
function base(complete = true) {
  let s = createWorkspace({ id: "w", ownerId: "owner", startDate: "2026-12-01" });
  for (const [id, balance] of [
    ["bank", 100000],
    ["sat", 20000],
  ] as const)
    s = run(s, {
      type: "createAccount",
      account: {
        id,
        name: id,
        short: id,
        color: "mps",
        currency: "EUR",
        role: "operativo",
        access: "immediata",
        openingDate: s.startDate,
        openingBalanceCents: balance,
      },
    });
  s = run(s, { type: "saveCreditCard", card, openingDebt: null });
  s = run(s, { type: "saveTopUpRule", rule });
  return complete ? run(s, { type: "completeSetup" }) : s;
}
const purchase = {
  id: "p",
  cardId: "card",
  date: "2026-12-09",
  description: "Vestiti",
  amountCents: 8000,
  fundId: null,
  recurringId: null,
  occurrenceDate: null,
};
const expense = {
  id: "spend",
  accountId: "sat",
  destinationId: null,
  kind: "expense" as const,
  amountCents: 5000,
  date: "2026-12-08",
  description: "Spesa Satispay",
  fundId: null,
  installmentId: null,
  recurringId: null,
  occurrenceDate: null,
};
describe("Carta a saldo", () => {
  it("assegna periodo e addebito successivo, ripristinando i giorni dopo febbraio", () => {
    expect(creditCardCycle(card, "2026-12-09")).toEqual({
      closingDate: "2026-12-31",
      dueDate: "2027-01-15",
    });
    expect(creditCardCycle({ closingDay: 20, paymentDay: 15 }, "2026-12-21")).toEqual({
      closingDate: "2027-01-20",
      dueDate: "2027-02-15",
    });
    expect(creditCardCycle({ closingDay: 31, paymentDay: 31 }, "2028-01-31")).toEqual({
      closingDate: "2028-01-31",
      dueDate: "2028-02-29",
    });
    expect(creditCardCycle(card, "2027-02-28").closingDate).toBe("2027-02-28");
    expect(creditCardCycle(card, "2027-03-01").closingDate).toBe("2027-03-31");
  });
  it("riduce libero e patrimonio all’acquisto, poi il saldo chiude il debito senza nuova spesa", () => {
    const initial = base();
    const s = run(initial, { type: "recordCardPurchase", purchase });
    expect(accountBalanceCents(s, "bank")).toBe(100000);
    expect(persistentAvailability(s, "2026-12-09")).toMatchObject({
      operatingFreeCents: 112000,
      netWorthCents: 112000,
      cardDebtCents: 8000,
    });
    const paid = run(s, {
      type: "settleCreditCard",
      settlementId: "pay",
      cardId: card.id,
      dueDate: "2027-01-15",
      date: "2027-01-15",
      amountCents: 8000,
    });
    expect(accountBalanceCents(paid, "bank")).toBe(92000);
    expect(persistentAvailability(paid, "2027-01-20")).toMatchObject({
      operatingFreeCents: 112000,
      netWorthCents: 112000,
      cardDebtCents: 0,
    });
    expect(initial.cardPurchases).toEqual([]);
    expect(() =>
      run(paid, {
        type: "settleCreditCard",
        settlementId: "twice",
        cardId: card.id,
        dueDate: "2027-01-15",
        date: "2027-01-15",
        amountCents: 8000,
      }),
    ).toThrow("saldato");
  });
  it("consuma il salvadanaio una sola volta e lo ripristina nello storno", () => {
    let s = base(false);
    s = run(s, {
      type: "createFund",
      fund: { id: "f", name: "Vestiti", role: "operativo", targetCents: 8000, targetDate: null },
      openingEntry: { id: "e", fundId: "f", date: s.startDate, kind: "opening", amountCents: 8000 },
    });
    s = run(s, { type: "completeSetup" });
    const before = persistentAvailability(s, "2026-12-09");
    s = run(s, { type: "recordCardPurchase", purchase: { ...purchase, fundId: "f" } });
    expect(persistentFundBalanceCents(s, "f")).toBe(0);
    expect(persistentAvailability(s, "2026-12-09").operatingFreeCents).toBe(
      before.operatingFreeCents,
    );
    s = run(s, { type: "voidCardPurchase", purchaseId: purchase.id, reason: "Inserimento errato" });
    expect(persistentFundBalanceCents(s, "f")).toBe(8000);
    expect(s.cardPurchases[0]?.voidReason).toBe("Inserimento errato");
  });
  it("sostituisce la prenotazione della ricorrenza e impedisce il doppio pagamento", () => {
    let s = base(false);
    s = run(s, {
      type: "createRecurring",
      rule: {
        id: "rec",
        accountId: "bank",
        fundId: null,
        amountCents: 8000,
        description: "Abbonamento",
        firstDate: "2026-12-09",
        frequency: "monthly",
      },
    });
    s = run(s, { type: "completeSetup" });
    const before = persistentAvailability(s, "2026-12-09").operatingFreeCents;
    s = run(s, {
      type: "recordCardPurchase",
      purchase: { ...purchase, recurringId: "rec", occurrenceDate: "2026-12-09" },
    });
    expect(persistentAvailability(s, "2026-12-09").operatingFreeCents).toBe(before);
    expect(() =>
      run(s, {
        type: "recordMovement",
        movement: {
          ...expense,
          id: "bankpayment",
          accountId: "bank",
          recurringId: "rec",
          occurrenceDate: "2026-12-09",
        },
      }),
    ).toThrow("già pagata");
  });
  it("rifiuta saldi errati, acquisti senza copertura e pagamenti prima della chiusura", () => {
    const s = run(base(), { type: "recordCardPurchase", purchase });
    expect(() =>
      run(s, {
        type: "settleCreditCard",
        settlementId: "pay",
        cardId: card.id,
        dueDate: "2027-01-15",
        date: "2027-01-15",
        amountCents: 7000,
      }),
    ).toThrow("totale");
    expect(() =>
      run(s, {
        type: "settleCreditCard",
        settlementId: "pay",
        cardId: card.id,
        dueDate: "2027-01-15",
        date: "2026-12-20",
        amountCents: 8000,
      }),
    ).toThrow("chiuso");
    expect(() =>
      run(s, {
        type: "recordCardPurchase",
        purchase: { ...purchase, id: "huge", amountCents: 200000 },
      }),
    ).toThrow("copertura");
  });
  it("registra debito iniziale senza richiedere acquisti antecedenti alla partenza", () => {
    let s = base();
    s = run(s, {
      type: "saveCreditCard",
      card: { ...card, id: "old" },
      openingDebt: { id: "old-debt", amountCents: 10000, dueDate: "2026-12-15" },
    });
    expect(pendingCardPurchases(s)).toHaveLength(1);
    expect(persistentAvailability(s, "2026-12-09").netWorthCents).toBe(110000);
  });
  it("conserva lo storico, riapre il debito stornando il saldo e protegge le riconciliazioni", () => {
    let s = run(base(), { type: "recordCardPurchase", purchase });
    s = run(s, {
      type: "settleCreditCard",
      settlementId: "pay",
      cardId: card.id,
      dueDate: "2027-01-15",
      date: "2027-01-15",
      amountCents: 8000,
    });
    expect(() => run(s, { type: "voidCardPurchase", purchaseId: "p", reason: "Errore" })).toThrow(
      "già saldato",
    );
    const undone = run(s, { type: "voidCardSettlement", settlementId: "pay", reason: "Errore" });
    expect(accountBalanceCents(undone, "bank")).toBe(100000);
    expect(creditCardStatements(undone)[0]?.amountCents).toBe(8000);
    s = run(s, { type: "reconcile", accountId: "bank", observedCents: 92000, reason: "Verifica" });
    expect(() =>
      run(s, { type: "voidCardSettlement", settlementId: "pay", reason: "Errore" }),
    ).toThrow("riconciliata");
  });
  it("permette configurazione dopo il primo utilizzo e impedisce cambi di conto con storico", () => {
    const s = run(base(), { type: "recordCardPurchase", purchase });
    expect(() =>
      run(s, { type: "saveCreditCard", card: { ...card, accountId: "sat" }, openingDebt: null }),
    ).toThrow("storico");
    const paused = run(s, {
      type: "saveCreditCard",
      card: { ...card, active: false },
      openingDebt: null,
    });
    expect(() =>
      run(paused, { type: "recordCardPurchase", purchase: { ...purchase, id: "other" } }),
    ).toThrow("disattivata");
    expect(persistentAvailability(paused, "2026-12-09").cardDebtCents).toBe(8000);
  });
});
describe("Reintegro periodico", () => {
  it("prevede la differenza dal target, contabilizza spesa e trasferimento senza doppio conteggio", () => {
    let s = run(base(), { type: "recordMovement", movement: expense });
    expect(topUpPreview(s, rule, "2026-12-14")).toMatchObject({
      occurrenceDate: "2026-12-14",
      amountCents: 5000,
    });
    const before = persistentAvailability(s, "2026-12-14");
    s = run(s, {
      type: "startTopUp",
      transferId: "t",
      ruleId: rule.id,
      occurrenceDate: "2026-12-14",
      date: "2026-12-14",
      amountCents: 5000,
      received: false,
    });
    expect(accountBalanceCents(s, "bank")).toBe(95000);
    expect(accountBalanceCents(s, "sat")).toBe(15000);
    expect(persistentLiquidityCents(s).immediata).toBe(110000);
    expect(persistentAvailability(s, "2026-12-14")).toMatchObject({
      operatingFreeCents: before.operatingFreeCents,
      netWorthCents: before.netWorthCents,
      topUpInTransitCents: 5000,
    });
    expect(topUpPreview(s, rule, "2026-12-14").amountCents).toBe(0);
    s = run(s, { type: "receiveTopUp", transferId: "t", date: "2026-12-15" });
    expect(accountBalanceCents(s, "sat")).toBe(20000);
    expect(persistentAvailability(s, "2026-12-15").operatingFreeCents).toBe(
      before.operatingFreeCents,
    );
    expect(() => run(s, { type: "receiveTopUp", transferId: "t", date: "2026-12-15" })).toThrow(
      "già arrivata",
    );
    expect(() =>
      run(s, {
        type: "startTopUp",
        transferId: "t2",
        ruleId: rule.id,
        occurrenceDate: "2026-12-14",
        date: "2026-12-14",
        amountCents: 5000,
        received: true,
      }),
    ).toThrow("già registrata");
  });
  it("tiene conto di denaro ricevuto, soglia e saldo oltre il target", () => {
    let s = run(base(), { type: "recordMovement", movement: expense });
    s = run(s, {
      type: "recordMovement",
      movement: { ...expense, id: "refund", amountCents: 3000, kind: "income" },
    });
    expect(topUpPreview(s, rule, "2026-12-14").amountCents).toBe(2000);
    expect(topUpPreview(s, { ...rule, minimumCents: 2500 }, "2026-12-14").amountCents).toBe(0);
    s = run(s, {
      type: "recordMovement",
      movement: { ...expense, id: "gift", amountCents: 10000, kind: "income" },
    });
    expect(topUpPreview(s, rule, "2026-12-14").amountCents).toBe(0);
  });
  it("gestisce calendario mensile a fine mese e non anticipa le scadenze", () => {
    const monthly = { ...rule, frequency: "monthly" as const, firstDate: "2026-12-31" };
    const s = run(base(), { type: "recordMovement", movement: expense });
    expect(topUpPreview(s, monthly, "2027-02-28").occurrenceDate).toBe("2027-02-28");
    expect(topUpPreview(s, monthly, "2027-03-31").occurrenceDate).toBe("2027-03-31");
    expect(topUpPreview(s, rule, "2026-12-02").occurrenceDate).toBe("2026-12-07");
    expect(() =>
      run(s, {
        type: "startTopUp",
        transferId: "t",
        ruleId: rule.id,
        occurrenceDate: "2026-12-14",
        date: "2026-12-13",
        amountCents: 5000,
        received: true,
      }),
    ).toThrow("Scadenza");
  });
  it("supporta trasferimento già arrivato e storno motivato, salvo riconciliazione", () => {
    let s = run(base(), { type: "recordMovement", movement: expense });
    s = run(s, {
      type: "startTopUp",
      transferId: "t",
      ruleId: rule.id,
      occurrenceDate: "2026-12-14",
      date: "2026-12-14",
      amountCents: 5000,
      received: true,
    });
    expect(accountBalanceCents(s, "sat")).toBe(20000);
    const undone = run(s, { type: "voidTopUp", transferId: "t", reason: "Duplicato" });
    expect(accountBalanceCents(undone, "sat")).toBe(15000);
    expect(accountBalanceCents(undone, "bank")).toBe(100000);
    s = run(s, { type: "reconcile", accountId: "sat", observedCents: 20000, reason: "Verifica" });
    expect(() => run(s, { type: "voidTopUp", transferId: "t", reason: "Errore" })).toThrow(
      "riconciliata",
    );
  });
  it("nega trasferimenti con saldo insufficiente e cambi di calendario dopo registrazioni", () => {
    let s = base();
    expect(() =>
      run(s, {
        type: "startTopUp",
        transferId: "t",
        ruleId: rule.id,
        occurrenceDate: "2026-12-14",
        date: "2026-12-14",
        amountCents: 200000,
        received: false,
      }),
    ).toThrow("insufficiente");
    s = run(s, {
      type: "startTopUp",
      transferId: "t",
      ruleId: rule.id,
      occurrenceDate: "2026-12-14",
      date: "2026-12-14",
      amountCents: 5000,
      received: true,
    });
    expect(() =>
      run(s, { type: "saveTopUpRule", rule: { ...rule, firstDate: "2026-12-15" } }),
    ).toThrow("storico");
    expect(() => run(s, { type: "receiveTopUp", transferId: "t", date: "2026-12-15" })).toThrow(
      "già arrivata",
    );
  });
});
describe("Compatibilità e idempotenza dei pagamenti", () => {
  it("legge documenti precedenti senza i nuovi gruppi", () => {
    const old = { ...base() } as Record<string, unknown>;
    for (const k of [
      "creditCards",
      "cardPurchases",
      "cardSettlements",
      "topUpRules",
      "topUpTransfers",
    ])
      delete old[k];
    expect(workspaceSchema.parse(old).creditCards).toEqual([]);
  });
  it("ripete una richiesta di acquisto senza duplicare debito e verifica il proprietario", () => {
    const s = base();
    const cmd = {
      id: "same",
      workspaceId: s.id,
      expectedVersion: s.version,
      operation: { type: "recordCardPurchase", purchase },
    };
    const saved = applyFinanceCommand(s, cmd, "owner", "2026-12-09");
    expect(applyFinanceCommand(saved, cmd, "owner", "2026-12-09")).toEqual(saved);
    expect(() => applyFinanceCommand(saved, cmd, "other", "2026-12-09")).toThrow("accessibile");
  });
});

it("prevede gli addebiti sul conto senza ridurre nuovamente il libero", () => {
  let s = run(base(), { type: "recordMovement", movement: expense });
  s = run(s, { type: "recordCardPurchase", purchase });
  const before = persistentAvailability(s, "2027-01-10");
  expect(paymentAccountForecast(s, "2027-01-10").find((f) => f.accountId === "bank")).toMatchObject(
    { balanceCents: 100000, outflowCents: 13000, projectedCents: 87000 },
  );
  expect(persistentAvailability(s, "2027-01-10")).toEqual(before);
  expect(() => run(s, { type: "saveTopUpRule", rule: { ...rule, id: "second" } })).toThrow(
    "già un reintegro",
  );
});

it("permette di correggere il debito carta e la data di partenza durante la configurazione", () => {
  let s = base(false);
  s = run(s, {
    type: "saveCreditCard",
    card,
    openingDebt: { id: "opening", amountCents: 5000, dueDate: "2026-12-15" },
  });
  s = run(s, {
    type: "saveCreditCard",
    card,
    openingDebt: { id: "opening", amountCents: 3000, dueDate: "2026-12-15" },
  });
  expect(persistentAvailability(s, "2026-12-09").cardDebtCents).toBe(3000);
  s = run(s, { type: "updateSetupStartDate", startDate: "2026-12-02" });
  expect(s.cardPurchases[0]?.date).toBe("2026-12-02");
  s = run(s, { type: "saveCreditCard", card, openingDebt: null });
  expect(persistentAvailability(s, "2026-12-09").cardDebtCents).toBe(0);
  expect(s.cardPurchases[0]?.voidedAt).toBeTruthy();
});

it("distingue libero complessivo e liquidità del conto che deve saldare la carta", () => {
  const s = run(base(), {
    type: "recordCardPurchase",
    purchase: { ...purchase, amountCents: 105000 },
  });
  expect(persistentAvailability(s, "2027-01-15").operatingFreeCents).toBe(15000);
  expect(
    paymentAccountForecast(s, "2027-01-15").find((f) => f.accountId === "bank")?.projectedCents,
  ).toBe(-5000);
  expect(() =>
    run(s, {
      type: "settleCreditCard",
      settlementId: "insufficient-bank",
      cardId: card.id,
      dueDate: "2027-01-15",
      date: "2027-01-15",
      amountCents: 105000,
    }),
  ).toThrow("conto di addebito insufficiente");
});

it("salva due periodi iniziali e chiude soltanto quello addebitato", () => {
  let s = base(false);
  const operation = {
    type: "saveCreditCard" as const,
    card,
    openingDebt: null,
    openingDebts: [
      {
        id: "closed-opening",
        period: "closed" as const,
        amountCents: 20000,
        dueDate: "2026-12-15",
      },
      {
        id: "current-opening",
        period: "current" as const,
        amountCents: 8000,
        dueDate: "2027-01-15",
      },
    ],
  };
  s = run(s, operation);
  expect(creditCardStatements(s).map((item) => [item.dueDate, item.amountCents])).toEqual([
    ["2026-12-15", 20000],
    ["2027-01-15", 8000],
  ]);
  expect(persistentAvailability(s, "2026-12-09")).toMatchObject({
    cardDebtCents: 28000,
    operatingFreeCents: 92000,
  });
  expect(accountBalanceCents(s, "bank")).toBe(100000);
  s = run(s, { type: "completeSetup" });
  s = run(s, {
    type: "settleCreditCard",
    cardId: card.id,
    settlementId: "dec-payment",
    dueDate: "2026-12-15",
    date: "2026-12-15",
    amountCents: 20000,
  });
  expect(creditCardStatements(s).map((item) => item.dueDate)).toEqual(["2027-01-15"]);
  expect(persistentAvailability(s, "2026-12-15")).toMatchObject({
    cardDebtCents: 8000,
    operatingFreeCents: 92000,
  });
  expect(() => run(s, operation)).toThrow("non possono essere riscritti");
});
it("corregge separatamente i due importi e conserva lo storico di quello azzerato", () => {
  let s = base(false);
  s = run(s, {
    type: "saveCreditCard",
    card,
    openingDebt: { id: "legacy-opening", amountCents: 20000, dueDate: "2026-12-15" },
  });
  s = run(s, {
    type: "saveCreditCard",
    card,
    openingDebt: null,
    openingDebts: [
      { id: "legacy-opening", period: "closed", amountCents: 18000, dueDate: "2026-12-15" },
      { id: "current-opening", period: "current", amountCents: 8000, dueDate: "2027-01-15" },
    ],
  });
  s = run(s, {
    type: "saveCreditCard",
    card,
    openingDebt: null,
    openingDebts: [
      { id: "current-opening", period: "current", amountCents: 9000, dueDate: "2027-01-15" },
    ],
  });
  expect(s.cardPurchases.find((p) => p.id === "legacy-opening")?.voidedAt).toBeTruthy();
  expect(persistentAvailability(s, "2026-12-09").cardDebtCents).toBe(9000);
  expect(() => run(s, { type: "saveCreditCard", card, openingDebt: null })).toThrow("Ricarica");
});
it("rifiuta periodi duplicati o scadenze incompatibili senza modificare lo spazio", () => {
  const s = base(false);
  const closed = {
    id: "closed",
    period: "closed" as const,
    amountCents: 1000,
    dueDate: "2026-12-15",
  };
  expect(() =>
    run(s, {
      type: "saveCreditCard",
      card,
      openingDebt: null,
      openingDebts: [closed, { ...closed, id: "duplicate" }],
    }),
  ).toThrow("un solo importo");
  expect(() =>
    run(s, {
      type: "saveCreditCard",
      card,
      openingDebt: null,
      openingDebts: [
        closed,
        { id: "current", period: "current", amountCents: 2000, dueDate: "2026-12-15" },
      ],
    }),
  ).toThrow("dopo l’estratto");
  expect(() =>
    run(s, {
      type: "saveCreditCard",
      card,
      openingDebt: null,
      openingDebts: [
        { id: "current", period: "current", amountCents: 2000, dueDate: "2026-12-20" },
      ],
    }),
  ).toThrow("seguire la sua chiusura");
  expect(s.cardPurchases).toEqual([]);
});

it("unisce i nuovi acquisti allo stesso periodo corrente importato, conservando la sua scadenza", () => {
  let s = base(false);
  s = run(s, {
    type: "saveCreditCard",
    card,
    openingDebt: null,
    openingDebts: [
      { id: "closed", period: "closed", amountCents: 20000, dueDate: "2026-12-15" },
      { id: "current", period: "current", amountCents: 8000, dueDate: "2027-01-16" },
    ],
  });
  s = run(s, { type: "completeSetup" });
  s = run(s, {
    type: "recordCardPurchase",
    purchase: { ...purchase, id: "later", amountCents: 2000 },
  });
  expect(creditCardStatements(s).map((item) => [item.dueDate, item.amountCents])).toEqual([
    ["2026-12-15", 20000],
    ["2027-01-16", 10000],
  ]);
  expect(s.cardPurchases.find((p) => p.id === "later")?.dueDate).toBe("2027-01-16");
});

it("il riepilogo del finanziamento esclude i pagamenti e li riapre dopo uno storno", () => {
  let s = base(false);
  s = run(s, {
    type: "createLiability",
    liability: {
      id: "loan",
      provider: "Klarna",
      description: "Bici",
      installments: [
        { id: "second", dueDate: "2027-01-10", amountCents: 2000, accountId: "bank", fundId: null },
        { id: "first", dueDate: "2026-12-10", amountCents: 1000, accountId: "bank", fundId: null },
      ],
    },
  });
  s = run(s, { type: "completeSetup" });
  expect(liabilityBalances(s)[0]).toMatchObject({
    outstandingCents: 3000,
    remainingCount: 2,
    next: { id: "first" },
  });
  s = run(s, {
    type: "recordMovement",
    movement: {
      ...expense,
      id: "loan-pay",
      accountId: "bank",
      date: "2026-12-10",
      installmentId: "first",
      amountCents: 1000,
    },
  });
  expect(liabilityBalances(s)[0]).toMatchObject({
    outstandingCents: 2000,
    remainingCount: 1,
    next: { id: "second" },
  });
  expect(liabilityBalances(s)[0]?.installments[0]?.paid).toBe(true);
  s = run(s, {
    type: "correctMovement",
    movementId: "loan-pay",
    reason: "Pagamento inserito per errore",
    replacement: null,
  });
  expect(liabilityBalances(s)[0]).toMatchObject({
    outstandingCents: 3000,
    remainingCount: 2,
    next: { id: "first" },
  });
  expect(liabilityBalances(s)[0]?.outstandingCents).toBe(
    persistentAvailability(s, "2027-01-20").installmentDebtCents,
  );
});

describe("Ricorrenze con metodo carta", () => {
  const recurring = {
    id: "card-sub",
    description: "Abbonamento carta",
    amountCents: 1500,
    accountId: "bank",
    cardId: "card",
    fundId: null,
    firstDate: "2027-01-20",
    frequency: "monthly" as const,
  };
  it("sostituisce la prenotazione con il debito carta e non accetta un addebito bancario duplicato", () => {
    let s = run(base(false), { type: "createRecurring", rule: recurring });
    s = run(s, { type: "completeSetup" });
    const before = persistentAvailability(s, "2027-01-20");
    expect(() =>
      run(s, {
        type: "recordMovement",
        movement: {
          ...expense,
          id: "wrong-bank",
          accountId: "bank",
          amountCents: 1500,
          date: "2027-01-20",
          recurringId: recurring.id,
          occurrenceDate: recurring.firstDate,
        },
      }),
    ).toThrow("non corrispondente");
    s = run(s, {
      type: "recordCardPurchase",
      purchase: {
        ...purchase,
        id: "subscription-purchase",
        date: "2027-01-20",
        amountCents: 1500,
        recurringId: recurring.id,
        occurrenceDate: recurring.firstDate,
      },
    });
    expect(persistentAvailability(s, "2027-01-20").operatingFreeCents).toBe(
      before.operatingFreeCents,
    );
    expect(accountBalanceCents(s, "bank")).toBe(100000);
    expect(() =>
      run(s, {
        type: "recordCardPurchase",
        purchase: {
          ...purchase,
          id: "duplicate-card",
          date: "2027-01-20",
          amountCents: 1500,
          recurringId: recurring.id,
          occurrenceDate: recurring.firstDate,
        },
      }),
    ).toThrow("già pagata");
    const debt = creditCardStatements(s)[0]!;
    const settled = run(
      s,
      {
        type: "settleCreditCard",
        settlementId: "sub-settlement",
        amountCents: debt.amountCents,
        cardId: "card",
        dueDate: debt.dueDate,
        date: "2027-02-15",
      },
      "2027-02-15",
    );
    expect(accountBalanceCents(settled, "bank")).toBe(98500);
    expect(settled.movements).toHaveLength(0);
  });
  it("rifiuta carte errate o inattive e protegge il conto collegato", () => {
    let s = base(false);
    expect(() =>
      run(s, { type: "createRecurring", rule: { ...recurring, cardId: "missing" } }),
    ).toThrow("carta attiva");
    expect(() =>
      run(s, { type: "createRecurring", rule: { ...recurring, accountId: "sat" } }),
    ).toThrow("non corrispondente");
    s = run(s, { type: "createRecurring", rule: recurring });
    expect(() =>
      run(s, { type: "saveCreditCard", card: { ...card, accountId: "sat" }, openingDebt: null }),
    ).toThrow("collegata a ricorrenze");
    s = run(s, { type: "saveCreditCard", card: { ...card, id: "second" }, openingDebt: null });
    s = run(s, { type: "completeSetup" });
    expect(() =>
      run(s, {
        type: "recordCardPurchase",
        purchase: {
          ...purchase,
          cardId: "second",
          date: "2027-01-20",
          recurringId: recurring.id,
          occurrenceDate: recurring.firstDate,
        },
      }),
    ).toThrow("non corrispondente");
  });
  it("prevede l’uscita bancaria al saldo dell’estratto, anziché alla data della ricorrenza", () => {
    let s = run(base(false), { type: "saveTopUpRule", rule: { ...rule, active: false } });
    s = run(s, {
      type: "createRecurring",
      rule: { ...recurring, firstDate: "2026-12-10", frequency: "yearly" },
    });
    expect(paymentAccountForecast(s, "2026-12-01")).toEqual([]);
    s = run(s, {
      type: "updateSetupRecurring",
      rule: { ...recurring, firstDate: "2026-12-25", frequency: "yearly" },
    });
    expect(paymentAccountForecast(s, "2026-12-20")[0]?.outflowCents).toBe(1500);
  });
});
