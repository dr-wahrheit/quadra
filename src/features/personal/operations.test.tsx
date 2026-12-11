import { useState } from "react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { PersonalOperations } from "./operations";
import {
  applyFinanceCommand,
  createWorkspace,
  accountBalanceCents,
  persistentFundBalanceCents,
  persistentLiquidityCents,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
const route = vi.hoisted(() => ({ pathname: "/movimenti" }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => unknown }) =>
    select({ location: route }),
}));
vi.mock("./client", () => ({
  personalToday: () => "2026-12-02",
  parseEuroInput: (s: string) => Math.round(Number(s.replace(",", ".")) * 100),
}));
let stored: PersistentWorkspace;
const run = (operation: FinanceCommand["operation"]) => {
  stored = applyFinanceCommand(
    stored,
    { id: crypto.randomUUID(), workspaceId: stored.id, expectedVersion: stored.version, operation },
    "owner",
    "2026-12-02",
  );
};
function Host() {
  const [state, setState] = useState(stored);
  return (
    <PersonalOperations
      state={state}
      disabled={false}
      summary={<p>Riepilogo personale</p>}
      send={async (operation) => {
        run(operation);
        setState(stored);
        return true;
      }}
    />
  );
}
beforeEach(() => {
  route.pathname = "/movimenti";
  stored = createWorkspace({ id: "personal", ownerId: "owner", startDate: "2026-12-02" });
  run({
    type: "createAccount",
    account: {
      id: "a",
      name: "Conto reale",
      short: "CR",
      currency: "EUR",
      role: "operativo",
      access: "immediata",
      color: "mps",
      openingDate: stored.startDate,
      openingBalanceCents: 100000,
    },
  });
  run({
    type: "createFund",
    fund: { id: "f", name: "Bici", role: "operativo", targetCents: 10000, targetDate: null },
    openingEntry: {
      id: "e",
      fundId: "f",
      amountCents: 10000,
      date: stored.startDate,
      kind: "opening",
    },
  });
  run({
    type: "createLiability",
    liability: {
      id: "l",
      provider: "Test",
      description: "Rata bici",
      installments: [
        { id: "i", accountId: "a", fundId: "f", dueDate: stored.startDate, amountCents: 1000 },
      ],
    },
  });
  run({ type: "completeSetup" });
});
afterEach(cleanup);
describe("Schermate operative personali", () => {
  it("distingue la liquidità fisica e ignora i conti archiviati", () => {
    expect(persistentLiquidityCents(stored)).toEqual({
      immediata: 100000,
      differita: 0,
      vincolata: 0,
    });
    const changed = {
      ...stored,
      accounts: stored.accounts.map((a) => ({ ...a, access: "differita" as const })),
    };
    expect(persistentLiquidityCents(changed)).toEqual({
      immediata: 0,
      differita: 100000,
      vincolata: 0,
    });
    expect(
      persistentLiquidityCents({
        ...changed,
        accounts: changed.accounts.map((a) => ({ ...a, archived: true })),
      }),
    ).toEqual({ immediata: 0, differita: 0, vincolata: 0 });
  });

  it("salva entrata e mostra il movimento dopo un nuovo caricamento", async () => {
    const view = render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Nuovo movimento" }));
    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "income" } });
    fireEvent.change(screen.getByLabelText("Descrizione"), { target: { value: "Stipendio" } });
    fireEvent.change(screen.getByLabelText("Importo (€)"), { target: { value: "120,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva movimento" }));
    await screen.findByText("Stipendio");
    expect(accountBalanceCents(stored, "a")).toBe(112050);
    view.unmount();
    render(<Host />);
    expect(screen.getByText("Stipendio")).toBeInTheDocument();
  });
  it("collega il pagamento alla rata e aggiorna insieme conto e salvadanaio", async () => {
    route.pathname = "/";
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Registra pagamento" }));
    fireEvent.click(screen.getByRole("button", { name: "Salva movimento" }));
    await waitFor(() => expect(stored.movements).toHaveLength(1));
    expect(stored.movements[0]?.installmentId).toBe("i");
    expect(accountBalanceCents(stored, "a")).toBe(99000);
    expect(persistentFundBalanceCents(stored, "f")).toBe(9000);
    expect(screen.queryByRole("button", { name: "Registra pagamento" })).not.toBeInTheDocument();
  });
  it("accantona senza cambiare il saldo fisico", async () => {
    route.pathname = "/fondi";
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Gestisci accantonamento" }));
    fireEvent.change(screen.getByLabelText("Importo da accantonare o liberare (€)"), {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salva accantonamento" }));
    await waitFor(() => expect(persistentFundBalanceCents(stored, "f")).toBe(12500));
    expect(accountBalanceCents(stored, "a")).toBe(100000);
  });
  it("riconcilia il saldo osservato e conserva la verifica", async () => {
    route.pathname = "/verifica";
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Nuova verifica" }));
    fireEvent.change(screen.getByLabelText("Saldo osservato (€)"), { target: { value: "1010" } });
    fireEvent.change(screen.getByLabelText("Nota della verifica"), {
      target: { value: "App banca" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Conferma verifica" }));
    await waitFor(() => expect(stored.snapshots).toHaveLength(1));
    expect(accountBalanceCents(stored, "a")).toBe(101000);
    expect(screen.getByText(/App banca/)).toBeInTheDocument();
  });
  it("il dettaglio conto mostra soltanto dati personali", () => {
    route.pathname = "/conti/a";
    render(<Host />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Conto reale");
    expect(screen.queryByText("MPS")).not.toBeInTheDocument();
  });
});

it("gestisce i conti dopo la configurazione senza permettere la riscrittura del saldo iniziale", async () => {
  run({
    type: "setFundContribution",
    fundId: "f",
    plan: { id: "keep-plan", amountCents: 1000, frequency: "monthly", firstDate: "2026-12-03" },
  });
  route.pathname = "/gestione";
  render(<Host />);
  fireEvent.click(screen.getByRole("button", { name: "Modifica conto Conto reale" }));
  expect(screen.getByLabelText("Saldo iniziale (€)")).toHaveAttribute("readonly");
  expect(screen.getByLabelText("Ruolo")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Nome del conto"), {
    target: { value: "Conto aggiornato" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Salva modifiche" }));
  await screen.findByText("Conto aggiornato");
  expect(stored.accounts[0]?.openingBalanceCents).toBe(100000);
  fireEvent.click(screen.getByRole("button", { name: "Salvadanai" }));
  fireEvent.click(screen.getByRole("button", { name: "Modifica salvadanaio Bici" }));
  expect(screen.getByLabelText(/Importo già accantonato/)).toHaveAttribute("readonly");
  fireEvent.change(screen.getByLabelText("Nome del salvadanaio"), {
    target: { value: "Bici futura" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Salva modifiche" }));
  await screen.findByText("Bici futura");
  expect(stored.fundContributionRules.find((r) => r.id === "keep-plan")?.active).toBe(true);
  expect(persistentFundBalanceCents(stored, "f")).toBe(10000);
});

it("nella gestione delle ricorrenze crea una versione futura e conserva il piano precedente", async () => {
  run({
    type: "addRecurring",
    rule: {
      id: "old-plan",
      description: "Abbonamento",
      accountId: "a",
      fundId: null,
      firstDate: "2026-12-02",
      frequency: "monthly",
      amountCents: 1500,
    },
  });
  route.pathname = "/gestione";
  render(<Host />);
  fireEvent.click(screen.getByRole("button", { name: "Ricorrenze" }));
  fireEvent.click(screen.getByRole("button", { name: "Modifica ricorrenza Abbonamento" }));
  expect(screen.getByLabelText("Prima scadenza")).toHaveAttribute("min", "2026-12-03");
  fireEvent.change(screen.getByLabelText("Prima scadenza"), { target: { value: "2027-01-02" } });
  fireEvent.change(screen.getByLabelText("Importo per scadenza (€)"), { target: { value: "20" } });
  fireEvent.click(screen.getByRole("button", { name: "Salva modifiche" }));
  await waitFor(() => expect(stored.recurringRules).toHaveLength(2));
  expect(stored.recurringRules[0]).toMatchObject({ amountCents: 1500, endedOn: "2026-12-02" });
  expect(stored.recurringRules[1]).toMatchObject({ amountCents: 2000, replacesId: "old-plan" });
  expect(screen.getByText("Storico dei piani precedenti")).toBeInTheDocument();
});

it("modifica in blocco le rate future lasciando intatta la rata già pagata", async () => {
  run({
    type: "addLiability",
    liability: {
      id: "bulk",
      description: "Piano futuro",
      provider: "Klarna",
      installments: [
        { id: "bulk-paid", dueDate: "2026-12-02", amountCents: 2000, accountId: "a", fundId: null },
        {
          id: "bulk-future",
          dueDate: "2027-01-02",
          amountCents: 2000,
          accountId: "a",
          fundId: null,
        },
      ],
    },
  });
  run({
    type: "recordMovement",
    movement: {
      id: "bulk-payment",
      kind: "expense",
      accountId: "a",
      destinationId: null,
      amountCents: 2000,
      date: "2026-12-02",
      description: "Rata pagata",
      installmentId: "bulk-paid",
      recurringId: null,
      occurrenceDate: null,
      fundId: null,
    },
  });
  const payments = structuredClone(stored.movements);
  route.pathname = "/gestione";
  render(<Host />);
  fireEvent.click(screen.getByRole("button", { name: "Rate" }));
  fireEvent.click(screen.getByRole("button", { name: "Modifica finanziamento Piano futuro" }));
  expect(screen.getByLabelText("Numero di rate residue")).toHaveValue(1);
  expect(screen.getByText("Rate con pagamenti registrati")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Importo di ogni rata (€)"), { target: { value: "25" } });
  fireEvent.click(screen.getByRole("button", { name: "Salva modifiche" }));
  await waitFor(() =>
    expect(stored.liabilities.find((l) => l.id === "bulk")?.installments[1]?.amountCents).toBe(
      2500,
    ),
  );
  expect(stored.liabilities.find((l) => l.id === "bulk")?.installments[0]?.amountCents).toBe(2000);
  expect(stored.movements).toEqual(payments);
});

it("trasferisce alla riserva una quota già accantonata dal modulo del salvadanaio", async () => {
  run({
    type: "addAccount",
    account: {
      id: "reserve",
      name: "Satispay riserva",
      short: "SR",
      color: "remunerato",
      currency: "EUR",
      role: "riserva",
      access: "vincolata",
      openingDate: stored.startDate,
      openingBalanceCents: 0,
    },
  });
  route.pathname = "/fondi";
  render(<Host />);
  fireEvent.click(screen.getByRole("button", { name: "Trasferisci e accantona" }));
  fireEvent.change(screen.getByLabelText("A quale conto"), { target: { value: "reserve" } });
  fireEvent.change(screen.getByLabelText("Importo trasferito (€)"), { target: { value: "50" } });
  fireEvent.change(screen.getByLabelText("Di cui già nel salvadanaio (€)"), {
    target: { value: "50" },
  });
  expect(
    screen.getByRole("button", { name: "Conferma trasferimento e accantonamento" }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByLabelText("Il denaro è già uscito dall’origine e arrivato a destinazione"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Conferma trasferimento e accantonamento" }));
  await waitFor(() => expect(stored.movements).toHaveLength(1));
  expect(persistentFundBalanceCents(stored, "f")).toBe(10000);
  expect(persistentFundBalanceCents(stored, "f", "riserva")).toBe(5000);
  expect(accountBalanceCents(stored, "a")).toBe(95000);
  expect(accountBalanceCents(stored, "reserve")).toBe(5000);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
