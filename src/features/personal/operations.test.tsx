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
