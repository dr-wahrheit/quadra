import { describe, expect, it } from "vitest";
import {
  addMovement,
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
  it("patrimonio 8220 e libero 2150, senza sottrarre i fondi di riserva agli operativi", () => {
    expect(totals(initialState())).toMatchObject({
      operating: 3620,
      reserve: 4800,
      assets: 8420,
      fundsOperating: 1270,
      fundsReserve: 1800,
      debt: 200,
      netWorth: 8220,
      free: 2150,
    });
  });
  it("allocare 100 riduce il libero, non saldi o patrimonio", () => {
    const start = initialState();
    const next = allocate(start, "gas", 100);
    expect(fundBalance(next, "gas")).toBe(280);
    expect(next.accounts).toEqual(start.accounts);
    expect(totals(next).free).toBe(2050);
    expect(totals(next).netWorth).toBe(8220);
  });
  it("liberare un fondo di riserva non rende operativo il capitale", () => {
    const next = allocate(initialState(), "emergenze", -100);
    expect(fundBalance(next, "emergenze")).toBe(1700);
    expect(totals(next).operating).toBe(3620);
    expect(totals(next).free).toBe(2150);
  });
  it("pagare 39 da fondo operativo mantiene il libero e riduce patrimonio di 39", () => {
    const next = addMovement(initialState(), movement({ fundId: "gas" }));
    expect(next.accounts.find((a) => a.id === "mps")?.balance).toBe(2061);
    expect(fundBalance(next, "gas")).toBe(141);
    expect(totals(next).free).toBe(2150);
    expect(totals(next).netWorth).toBe(8181);
    expect(next.entries.at(-1)?.transactionId).toBe(next.transactions[0]?.id);
  });
  it("spesa senza fondo riduce libero e patrimonio", () => {
    const next = addMovement(initialState(), movement());
    expect(totals(next).free).toBe(2111);
    expect(totals(next).netWorth).toBe(8181);
  });
  it("trasferimento stesso perimetro lascia libero e patrimonio invariati", () => {
    const next = addMovement(
      initialState(),
      movement({ kind: "trasferimento", destinationId: "n26", amount: 100 }),
    );
    expect(totals(next).netWorth).toBe(8220);
    expect(totals(next).free).toBe(2150);
    expect(next.accounts.find((a) => a.id === "n26")?.balance).toBe(1300);
  });
  it("rata 100 riduce denaro e debito, non riduce nuovamente libero e patrimonio", () => {
    const next = payInstallment(initialState(), "i2");
    expect(totals(next).debt).toBe(100);
    expect(totals(next).operating).toBe(3520);
    expect(totals(next).free).toBe(2150);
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
    expect(totals(s).free).toBe(2150);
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
