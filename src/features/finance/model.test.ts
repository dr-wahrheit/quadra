import { describe, expect, it } from "vitest";
import {
  addMovement,
  recurringOccurrences,
  forecastEnd,
  requestReserveTransfer,
  advanceReserveTransfer,
  allocate,
  DEMO_DATE,
  fundBalance,
  initialState,
  payInstallment,
  reconcile,
  totals,
  type MovementInput,
} from "./model";
const movement = (changes: Partial<MovementInput> = {}): MovementInput => ({
  kind: "uscita",
  accountId: "mps",
  destinationId: "",
  fundId: "",
  amount: 39,
  description: "Gas",
  date: DEMO_DATE,
  category: "Utenze",
  ...changes,
});
describe("Regole finanziarie del brief", () => {
  it("patrimonio 8220 e libero 2137,01, senza sottrarre i fondi di riserva agli operativi", () => {
    expect(totals(initialState())).toMatchObject({
      operating: 3620,
      reserve: 4800,
      assets: 8420,
      fundsOperating: 1270,
      fundsReserve: 1800,
      debt: 200,
      netWorth: 8220,
      free: 2137.01,
    });
  });
  it("allocare 100 riduce il libero, non saldi o patrimonio", () => {
    const start = initialState();
    const next = allocate(start, "gas", 100);
    expect(fundBalance(next, "gas")).toBe(280);
    expect(next.accounts).toEqual(start.accounts);
    expect(totals(next).free).toBe(2037.01);
    expect(totals(next).netWorth).toBe(8220);
  });
  it("liberare un fondo di riserva non rende operativo il capitale", () => {
    const next = allocate(initialState(), "emergenze", -100);
    expect(fundBalance(next, "emergenze")).toBe(1700);
    expect(totals(next).operating).toBe(3620);
    expect(totals(next).free).toBe(2137.01);
  });
  it("pagare 39 da fondo operativo mantiene il libero e riduce patrimonio di 39", () => {
    const next = addMovement(initialState(), movement({ fundId: "gas" }));
    expect(next.accounts.find((a) => a.id === "mps")?.balance).toBe(2061);
    expect(fundBalance(next, "gas")).toBe(141);
    expect(totals(next).free).toBe(2137.01);
    expect(totals(next).netWorth).toBe(8181);
    expect(next.entries.at(-1)?.transactionId).toBe(next.transactions[0]?.id);
  });
  it("spesa senza fondo riduce libero e patrimonio", () => {
    const next = addMovement(initialState(), movement());
    expect(totals(next).free).toBe(2098.01);
    expect(totals(next).netWorth).toBe(8181);
  });
  it("trasferimento stesso perimetro lascia libero e patrimonio invariati", () => {
    const next = addMovement(
      initialState(),
      movement({ kind: "trasferimento", destinationId: "n26", amount: 100 }),
    );
    expect(totals(next).netWorth).toBe(8220);
    expect(totals(next).free).toBe(2137.01);
    expect(next.accounts.find((a) => a.id === "n26")?.balance).toBe(1300);
  });
  it("rata 100 riduce denaro e debito, non riduce nuovamente libero e patrimonio", () => {
    const next = payInstallment(initialState(), "i2");
    expect(totals(next).debt).toBe(100);
    expect(totals(next).operating).toBe(3520);
    expect(totals(next).free).toBe(2137.01);
    expect(totals(next).netWorth).toBe(8220);
  });
  it("impedisce spese con fondo insufficiente", () => {
    expect(() => addMovement(initialState(), movement({ fundId: "gas", amount: 181 }))).toThrow(
      "Fondo insufficiente",
    );
  });
  it("non usa un fondo di riserva per un conto operativo", () => {
    expect(() => addMovement(initialState(), movement({ fundId: "emergenze" }))).toThrow(
      "stesso perimetro",
    );
  });
  it("snapshot coincidente non genera movimento o rettifica", () => {
    const next = reconcile(initialState(), "mps", 2100, DEMO_DATE, "");
    expect(next.snapshots[0]?.registered).toBe(2100);
    expect(next.transactions).toHaveLength(5);
  });
  it("rettifica richiede motivazione e viene tracciata", () => {
    expect(() => reconcile(initialState(), "mps", 2090, DEMO_DATE, "")).toThrow("motivazione");
    const next = reconcile(initialState(), "mps", 2090, DEMO_DATE, "Commissione mancante");
    expect(next.transactions[0]).toMatchObject({
      kind: "rettifica",
      amount: -10,
      status: "reconciled",
    });
    expect(next.snapshots[0]).toMatchObject({
      observed: 2090,
      registered: 2100,
      reason: "Commissione mancante",
    });
  });
  it("riconcilia qualsiasi conto, comprese entrambe le disponibilità Satispay", () => {
    for (const a of initialState().accounts)
      expect(
        reconcile(initialState(), a.id, a.balance, DEMO_DATE, "").snapshots[0]?.accountId,
      ).toBe(a.id);
  });
  it("accessibilità e ruolo restano indipendenti", () => {
    const s = initialState();
    s.accounts = s.accounts.map((a) => (a.id === "santander" ? { ...a, access: "immediata" } : a));
    expect(totals(s).immediate).toBe(6620);
    expect(totals(s).free).toBe(2137.01);
  });
  it("non tratta un trasferimento riserva-operativo come un semplice accredito", () => {
    expect(() =>
      addMovement(
        initialState(),
        movement({
          kind: "trasferimento",
          accountId: "santander",
          destinationId: "mps",
          amount: 100,
        }),
      ),
    ).toThrow("copertura");
  });
});

describe("Ricorrenze nei 30 giorni, senza doppio conteggio", () => {
  it("accantona Streaming e usa il fondo per Gas", () => {
    const s = initialState();
    expect(recurringOccurrences(s).map((r) => [r.id, r.uncovered])).toEqual([
      ["gas-monthly", 0],
      ["streaming-monthly", 12.99],
    ]);
    expect(totals(s)).toMatchObject({ recurringUncovered: 12.99, free: 2137.01, netWorth: 8220 });
    expect(forecastEnd()).toBe("2026-12-25");
  });
  it("include il primo e il trentesimo giorno, esclude il trentunesimo", () => {
    const s = initialState();
    s.recurringRules = [DEMO_DATE, "2026-12-25", "2026-12-26"].map((date, i) => ({
      id: String(i),
      description: "Ricorrenza",
      accountId: "mps",
      fundId: null,
      amount: 10,
      nextDate: date,
      category: "Altro",
    }));
    expect(recurringOccurrences(s).map((r) => r.occurrenceDate)).toEqual([DEMO_DATE, "2026-12-25"]);
  });
  it("il pagamento sostituisce l’accantonamento, non lo somma", () => {
    const s = initialState();
    const paid = addMovement(
      s,
      movement({
        accountId: "n26",
        amount: 12.99,
        description: "Streaming pagato",
        recurringId: "streaming-monthly",
        occurrenceDate: "2026-12-05",
      }),
    );
    expect(totals(paid).free).toBe(totals(s).free);
    expect(totals(paid).recurringUncovered).toBe(0);
    expect(totals(paid).netWorth).toBe(8207.01);
    expect(recurringOccurrences(paid).map((r) => r.id)).toEqual(["gas-monthly"]);
    expect(() =>
      addMovement(
        paid,
        movement({ recurringId: "streaming-monthly", occurrenceDate: "2026-12-05", amount: 12.99 }),
      ),
    ).toThrow("già registrata");
  });
  it("usa l’importo effettivamente pagato se diverso dalla previsione", () => {
    const s = addMovement(
      initialState(),
      movement({ amount: 10, recurringId: "streaming-monthly", occurrenceDate: "2026-12-05" }),
    );
    expect(totals(s).free).toBe(2140);
  });
  it("pagare la bolletta dal fondo lascia invariato il libero", () => {
    const s = addMovement(
      initialState(),
      movement({ fundId: "gas", recurringId: "gas-monthly", occurrenceDate: "2026-11-27" }),
    );
    expect(totals(s).free).toBe(2137.01);
    expect(fundBalance(s, "gas")).toBe(141);
    expect(recurringOccurrences(s).map((r) => r.id)).toEqual(["streaming-monthly"]);
  });
  it("non considera pagata una ricorrenza solo perché la descrizione coincide", () => {
    const s = addMovement(initialState(), movement({ amount: 12.99, description: "Streaming" }));
    expect(totals(s).recurringUncovered).toBe(12.99);
  });
  it("non usa due volte il saldo di un fondo per più scadenze", () => {
    const s = initialState();
    s.recurringRules = [1, 2].map((i) => ({
      id: `gas-${i}`,
      description: "Gas",
      accountId: "mps",
      fundId: "gas",
      amount: 100,
      nextDate: `2026-12-0${i}`,
      category: "Utenze",
    }));
    expect(recurringOccurrences(s).map((r) => r.uncovered)).toEqual([0, 20]);
    expect(totals(s).recurringUncovered).toBe(20);
  });
  it("destinare denaro a un fondo riduce la quota ricorrente scoperta", () => {
    const s = initialState();
    s.recurringRules[0]!.amount = 200;
    expect(totals(s).recurringUncovered).toBe(32.99);
    const next = allocate(s, "gas", 20);
    expect(totals(next).recurringUncovered).toBe(12.99);
    expect(totals(next).free).toBe(totals(s).free);
  });
  it("non accantona di nuovo una ricorrenza collegata a una rata", () => {
    const s = initialState();
    s.recurringRules.push({
      id: "klarna-rule",
      description: "Klarna",
      accountId: "n26",
      fundId: null,
      amount: 100,
      nextDate: "2026-12-02",
      category: "Rate",
      installmentId: "i2",
    });
    expect(totals(s).recurringUncovered).toBe(12.99);
    expect(totals(s).uncovered).toBe(200);
  });
  it("gestisce fine mese senza saltare febbraio", () => {
    const s = initialState();
    s.recurringRules = [
      {
        id: "month-end",
        description: "Mensile",
        accountId: "mps",
        fundId: null,
        amount: 10,
        nextDate: "2027-01-31",
        category: "Altro",
      },
    ];
    expect(recurringOccurrences(s, "2027-01-31").map((r) => r.occurrenceDate)).toEqual([
      "2027-01-31",
      "2027-02-28",
    ]);
    expect(recurringOccurrences(s, "2027-03-01").map((r) => r.occurrenceDate)).toEqual([]);
    expect(recurringOccurrences(s, "2027-03-02").map((r) => r.occurrenceDate)).toEqual([
      "2027-03-31",
    ]);
  });
});
describe("Richiesta, denaro in viaggio, arrivo", () => {
  const request = (s = initialState(), amount = 100) =>
    requestReserveTransfer(s, {
      accountId: "satispay-reserve",
      destinationId: "mps",
      amount,
      expectedDate: "2026-11-30",
    });
  it("la richiesta riserva la somma ma non cambia saldi, libero o patrimonio", () => {
    const s = initialState(),
      next = request(s);
    expect(next.accounts).toEqual(s.accounts);
    expect(next.transactions).toEqual(s.transactions);
    expect(totals(next)).toMatchObject({
      netWorth: 8220,
      free: 2137.01,
      reserveFree: 2900,
      reservedTransfers: 100,
      inTransit: 0,
    });
  });
  it("l’uscita riduce il saldo e conserva il denaro in viaggio una sola volta", () => {
    const s = request(),
      next = advanceReserveTransfer(s, s.reserveTransfers[0]!.id, "send");
    expect(next.accounts.find((a) => a.id === "satispay-reserve")?.balance).toBe(700);
    expect(next.accounts.find((a) => a.id === "mps")?.balance).toBe(2100);
    expect(next.transactions[0]).toMatchObject({
      kind: "trasferimento",
      status: "pending",
      amount: 100,
    });
    expect(totals(next)).toMatchObject({
      netWorth: 8220,
      assets: 8420,
      reserve: 4800,
      inTransit: 100,
      free: 2137.01,
      reserveFree: 2900,
    });
  });
  it("solo l’arrivo aumenta il libero, senza secondo addebito", () => {
    const s = request(),
      id = s.reserveTransfers[0]!.id;
    const sent = advanceReserveTransfer(s, id, "send"),
      next = advanceReserveTransfer(sent, id, "receive");
    expect(next.accounts.find((a) => a.id === "mps")?.balance).toBe(2200);
    expect(next.accounts.find((a) => a.id === "satispay-reserve")?.balance).toBe(700);
    expect(next.transactions).toHaveLength(initialState().transactions.length + 1);
    expect(next.transactions[0]?.id).toBe(sent.transactions[0]?.id);
    expect(next.transactions[0]?.status).toBe("confirmed");
    expect(totals(next)).toMatchObject({
      netWorth: 8220,
      inTransit: 0,
      free: 2237.01,
      reserve: 4700,
      reserveFree: 2900,
    });
    expect(() => advanceReserveTransfer(next, id, "receive")).toThrow("già registrato");
  });
  it("non permette arrivi senza uscita o annullamenti dopo l’uscita", () => {
    const s = request(),
      id = s.reserveTransfers[0]!.id;
    expect(() => advanceReserveTransfer(s, id, "receive")).toThrow("non consentito");
    expect(() =>
      advanceReserveTransfer(advanceReserveTransfer(s, id, "send"), id, "cancel"),
    ).toThrow("non consentito");
  });
  it("annullare una richiesta libera la prenotazione senza movimenti", () => {
    const s = request(),
      next = advanceReserveTransfer(s, s.reserveTransfers[0]!.id, "cancel");
    expect(next.accounts).toEqual(initialState().accounts);
    expect(next.transactions).toHaveLength(5);
    expect(totals(next).reserveFree).toBe(3000);
  });
  it("protegge fondi di riserva e richieste concorrenti", () => {
    const s = request(initialState(), 600);
    expect(() => request(s, 300)).toThrow("non già destinati");
    expect(() => allocate(s, "emergenze", 2401)).toThrow("insufficiente");
    expect(() =>
      requestReserveTransfer(initialState(), {
        accountId: "santander",
        destinationId: "mps",
        amount: 3000.01,
      }),
    ).toThrow("non già destinati");
    expect(() => addMovement(s, movement({ accountId: "satispay-reserve", amount: 201 }))).toThrow(
      "insufficiente",
    );
  });
  it("non usa prelievi in viaggio per coprire una rettifica negativa", () => {
    const s = request(initialState(), 600),
      sent = advanceReserveTransfer(s, s.reserveTransfers[0]!.id, "send");
    expect(() => reconcile(sent, "santander", 0, DEMO_DATE, "Saldo osservato")).toThrow(
      "impegni non coperti",
    );
  });
  it("controlla perimetro, importo e date senza modificare lo stato", () => {
    const s = initialState();
    expect(() => request(s, Number.NaN)).toThrow("positivo");
    expect(() =>
      requestReserveTransfer(s, { accountId: "mps", destinationId: "n26", amount: 100 }),
    ).toThrow("riserva");
    expect(() =>
      requestReserveTransfer(s, {
        accountId: "santander",
        destinationId: "mps",
        amount: 100,
        expectedDate: "2026-11-25",
      }),
    ).toThrow("passato");
    expect(s.reserveTransfers).toHaveLength(0);
  });
});
