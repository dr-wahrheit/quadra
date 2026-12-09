import { describe, expect, it } from "vitest";
import {
  applySetupCommand,
  centsSchema,
  createWorkspace,
  dateSchema,
  type PersistentWorkspace,
  type SetupCommand,
} from "./persistence";
const account = {
  id: "mps",
  name: "MPS",
  short: "M",
  color: "mps" as const,
  currency: "EUR" as const,
  role: "operativo" as const,
  access: "immediata" as const,
  openingDate: "2026-11-27",
  openingBalanceCents: 10000,
};
const fresh = () => createWorkspace({ id: "space", ownerId: "owner", startDate: "2026-11-27" });
const command = (
  state: PersistentWorkspace,
  operation: SetupCommand["operation"],
  id = String(state.version),
): SetupCommand => ({ id, workspaceId: state.id, expectedVersion: state.version, operation });
describe("Contratto di configurazione persistente", () => {
  it("salva colori esadecimali e mantiene la compatibilità con la palette precedente", () => {
    for (const color of ["#12AbEF", "mps", "remunerato"]) {
      const state = fresh();
      const saved = applySetupCommand(
        state,
        command(state, { type: "createAccount", account: { ...account, color } }),
        "owner",
      );
      expect(saved.accounts[0]?.color).toBe(color);
    }
    for (const color of ["#abc", "red", "#12345g", "url(https://example.com)"]) {
      const state = fresh();
      expect(() =>
        applySetupCommand(
          state,
          command(state, { type: "createAccount", account: { ...account, color } }),
          "owner",
        ),
      ).toThrow();
    }
  });
  it("parte senza fixture e conserva il documento dopo serializzazione", () => {
    const state = fresh();
    expect(state.accounts).toEqual([]);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
  it("accetta solo centesimi interi sicuri e date civili reali", () => {
    for (const value of [1.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
      expect(centsSchema.safeParse(value).success).toBe(false);
    expect(dateSchema.safeParse("2026-02-29").success).toBe(false);
    expect(dateSchema.safeParse("2028-02-29").success).toBe(true);
  });
  it("nega accessi tra proprietari e spazi anche per richieste duplicate", () => {
    const s = fresh();
    const c = command(s, { type: "createAccount", account });
    const saved = applySetupCommand(s, c, "owner");
    expect(() => applySetupCommand(saved, c, "other")).toThrow("accessibile");
    expect(() => applySetupCommand(s, { ...c, workspaceId: "other" }, "owner")).toThrow(
      "accessibile",
    );
  });
  it("ripete lo stesso comando senza duplicare dati e rifiuta il riuso con dati diversi", () => {
    const s = fresh();
    const c = command(s, { type: "createAccount", account });
    const saved = applySetupCommand(s, c, "owner");
    expect(applySetupCommand(saved, c, "owner")).toEqual(saved);
    expect(() =>
      applySetupCommand(
        saved,
        { ...c, operation: { type: "createAccount", account: { ...account, name: "Altro" } } },
        "owner",
      ),
    ).toThrow("già usato");
    expect(s.accounts).toEqual([]);
  });
  it("rifiuta scritture concorrenti su una versione superata", () => {
    const s = fresh();
    const c = command(s, { type: "createAccount", account });
    const saved = applySetupCommand(s, c, "owner");
    expect(() => applySetupCommand(saved, { ...c, id: "second" }, "owner")).toThrow(
      "altro dispositivo",
    );
  });
  it("alloca i fondi solo nel perimetro corretto e non muta lo stato su errore", () => {
    let s = applySetupCommand(
      fresh(),
      command(fresh(), { type: "createAccount", account }),
      "owner",
    );
    s = applySetupCommand(
      s,
      command(s, {
        type: "createFund",
        fund: { id: "gas", name: "Gas", role: "operativo", targetCents: 10000, targetDate: null },
      }),
      "owner",
    );
    const entry = {
      id: "opening",
      fundId: "gas",
      amountCents: 6000,
      date: "2026-11-27",
      kind: "opening" as const,
    };
    s = applySetupCommand(s, command(s, { type: "allocateOpening", entry }), "owner");
    expect(s.accounts[0]?.openingBalanceCents).toBe(10000);
    expect(() =>
      applySetupCommand(
        s,
        command(s, { type: "allocateOpening", entry: { ...entry, id: "overflow" } }),
        "owner",
      ),
    ).toThrow("copertura");
    expect(s.openingEntries).toHaveLength(1);
    s = applySetupCommand(
      s,
      command(s, {
        type: "createFund",
        fund: {
          id: "reserve",
          name: "Riserva",
          role: "riserva",
          targetCents: 10000,
          targetDate: null,
        },
      }),
      "owner",
    );
    expect(() =>
      applySetupCommand(
        s,
        command(s, {
          type: "allocateOpening",
          entry: { ...entry, id: "reserve", fundId: "reserve", amountCents: 1 },
        }),
        "owner",
      ),
    ).toThrow("copertura");
  });
  it("chiude la configurazione una sola volta e impedisce nuovi saldi iniziali", () => {
    let s = fresh();
    expect(() => applySetupCommand(s, command(s, { type: "completeSetup" }), "owner")).toThrow(
      "almeno un conto",
    );
    s = applySetupCommand(s, command(s, { type: "createAccount", account }), "owner");
    const c = command(s, { type: "completeSetup" });
    s = applySetupCommand(s, c, "owner");
    expect(applySetupCommand(s, c, "owner")).toEqual(s);
    expect(() =>
      applySetupCommand(
        s,
        command(s, { type: "createAccount", account: { ...account, id: "new" } }),
        "owner",
      ),
    ).toThrow("già completata");
  });
  it("rifiuta date iniziali incoerenti e campi non previsti", () => {
    const s = fresh();
    expect(() =>
      applySetupCommand(
        s,
        command(s, { type: "createAccount", account: { ...account, openingDate: "2026-11-26" } }),
        "owner",
      ),
    ).toThrow("data di partenza");
    expect(() =>
      applySetupCommand(
        s,
        { ...command(s, { type: "createAccount", account }), ownerId: "forged" },
        "owner",
      ),
    ).toThrow();
  });
});
