import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PaymentActivity, PaymentSettings } from "./payment-tools";
import { PersonalOperations } from "./operations";
import {
  accountBalanceCents,
  applyFinanceCommand,
  createWorkspace,
  persistentAvailability,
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
  personalToday: () => "2027-01-20",
  parseEuroInput: (s: string) => Math.round(Number(s.replace(",", ".")) * 100),
}));
let stored: PersistentWorkspace;
let sequence = 0;
function run(operation: FinanceCommand["operation"]) {
  stored = applyFinanceCommand(
    stored,
    { id: `u${++sequence}`, workspaceId: stored.id, expectedVersion: stored.version, operation },
    "owner",
    "2027-01-20",
  );
}
function Host({ view = "settings" }: { view?: "settings" | "activity" | "operations" }) {
  const [state, setState] = useState(stored);
  const props = {
    state,
    disabled: false,
    send: async (operation: FinanceCommand["operation"]) => {
      run(operation);
      setState(stored);
      return true;
    },
  };
  return view === "settings" ? (
    <PaymentSettings {...props} />
  ) : view === "activity" ? (
    <PaymentActivity {...props} />
  ) : (
    <PersonalOperations {...props} summary={<p>Riepilogo</p>} />
  );
}
beforeEach(() => {
  route.pathname = "/movimenti";
  stored = createWorkspace({ id: "w", ownerId: "owner", startDate: "2026-12-01" });
  for (const [id, balance] of [
    ["bank", 100000],
    ["sat", 15000],
  ] as const)
    run({
      type: "createAccount",
      account: {
        id,
        name: id === "bank" ? "Banca" : "Satispay",
        short: id,
        color: "mps",
        currency: "EUR",
        role: "operativo",
        access: "immediata",
        openingDate: stored.startDate,
        openingBalanceCents: balance,
      },
    });
  run({ type: "completeSetup" });
});
afterEach(cleanup);
describe("Carte e reintegri nell’interfaccia", () => {
  it("configura una carta dopo l’apertura dello spazio", async () => {
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi carta di credito" }));
    fireEvent.change(screen.getByLabelText("Nome carta"), { target: { value: "Visa" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva carta" }));
    await screen.findByText("Visa");
    expect(stored.creditCards[0]).toMatchObject({
      name: "Visa",
      accountId: "bank",
      closingDay: 31,
      paymentDay: 15,
    });
  });
  it("configura un reintegro settimanale con target e soglia", async () => {
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi reintegro" }));
    fireEvent.change(screen.getByLabelText("Prima ricarica prevista"), {
      target: { value: "2027-01-18" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salva reintegro" }));
    await screen.findByText("Ricarica Satispay");
    expect(stored.topUpRules[0]).toMatchObject({
      accountId: "bank",
      destinationId: "sat",
      targetCents: 20000,
      minimumCents: 500,
      frequency: "weekly",
    });
  });
  it("registra un acquisto carta dal form movimenti e lo conserva dopo il ricaricamento", async () => {
    run({
      type: "saveCreditCard",
      card: {
        id: "card",
        name: "Visa",
        accountId: "bank",
        closingDay: 31,
        paymentDay: 15,
        active: true,
      },
      openingDebt: null,
    });
    const view = render(<Host view="operations" />);
    fireEvent.click(screen.getByRole("button", { name: "Nuovo movimento" }));
    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "card_purchase" } });
    fireEvent.change(screen.getByLabelText("Descrizione"), { target: { value: "Scarpe" } });
    fireEvent.change(screen.getByLabelText("Importo (€)"), { target: { value: "80" } });
    fireEvent.change(screen.getByLabelText("Data movimento"), { target: { value: "2026-12-09" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva movimento" }));
    await screen.findByText("Scarpe");
    expect(accountBalanceCents(stored, "bank")).toBe(100000);
    expect(persistentAvailability(stored, "2027-01-20").cardDebtCents).toBe(8000);
    view.unmount();
    render(<Host view="operations" />);
    expect(screen.getByText("Scarpe")).toBeInTheDocument();
  });
  it("conferma il saldo carta senza conteggiare una nuova spesa", async () => {
    run({
      type: "saveCreditCard",
      card: {
        id: "card",
        name: "Visa",
        accountId: "bank",
        closingDay: 31,
        paymentDay: 15,
        active: true,
      },
      openingDebt: { id: "opening", amountCents: 8000, dueDate: "2027-01-15" },
    });
    const before = persistentAvailability(stored, "2027-01-20").operatingFreeCents;
    render(<Host view="activity" />);
    fireEvent.click(screen.getByRole("button", { name: "Registra saldo carta" }));
    fireEvent.click(screen.getByRole("button", { name: "Conferma registrazione" }));
    await waitFor(() => expect(stored.cardSettlements).toHaveLength(1));
    expect(accountBalanceCents(stored, "bank")).toBe(92000);
    expect(persistentAvailability(stored, "2027-01-20").operatingFreeCents).toBe(before);
  });
  it("mostra il reintegro stimato e conferma separatamente invio e arrivo", async () => {
    run({
      type: "saveTopUpRule",
      rule: {
        id: "r",
        name: "Ricarica Satispay",
        accountId: "bank",
        destinationId: "sat",
        targetCents: 20000,
        minimumCents: 500,
        firstDate: "2027-01-18",
        frequency: "weekly",
        active: true,
      },
    });
    render(<Host view="activity" />);
    fireEvent.click(screen.getByRole("button", { name: "Registra ricarica" }));
    expect(screen.getByLabelText("Importo effettivo della ricarica (€)")).toHaveValue("50.00");
    fireEvent.click(screen.getByRole("button", { name: "Conferma registrazione" }));
    await screen.findByRole("button", { name: "Conferma arrivo" });
    expect(accountBalanceCents(stored, "sat")).toBe(15000);
    fireEvent.click(screen.getByRole("button", { name: "Conferma arrivo" }));
    fireEvent.click(screen.getByRole("button", { name: "Conferma registrazione" }));
    await waitFor(() => expect(accountBalanceCents(stored, "sat")).toBe(20000));
    expect(stored.topUpTransfers).toHaveLength(1);
    expect(stored.movements).toEqual([]);
  });
});

it("inserisce i due periodi della carta con importi e scadenze distinti", async () => {
  render(<Host />);
  fireEvent.click(screen.getByRole("button", { name: "Aggiungi carta di credito" }));
  fireEvent.change(screen.getByLabelText("Nome carta"), { target: { value: "Due periodi" } });
  fireEvent.change(screen.getByLabelText("Importo estratto già chiuso (€)"), {
    target: { value: "200" },
  });
  fireEvent.change(screen.getByLabelText("Data addebito estratto già chiuso"), {
    target: { value: "2026-12-15" },
  });
  fireEvent.change(screen.getByLabelText("Importo periodo in corso alla partenza (€)"), {
    target: { value: "80" },
  });
  fireEvent.change(screen.getByLabelText("Data addebito periodo in corso"), {
    target: { value: "2027-01-15" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Salva carta" }));
  await screen.findByText("Due periodi");
  expect(stored.cardPurchases.map((p) => [p.openingPeriod, p.amountCents, p.dueDate])).toEqual([
    ["closed", 20000, "2026-12-15"],
    ["current", 8000, "2027-01-15"],
  ]);
});

it("apre la carta in modale e annulla senza creare registrazioni", async () => {
  const version = stored.version;
  render(<Host />);
  const add = screen.getByRole("button", { name: "Aggiungi carta di credito" });
  expect(screen.queryByLabelText("Nome carta")).not.toBeInTheDocument();
  fireEvent.click(add);
  const dialog = screen.getByRole("dialog", { name: "Nuova carta a saldo" });
  fireEvent.change(within(dialog).getByLabelText("Nome carta"), {
    target: { value: "Non salvata" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Annulla" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(stored.version).toBe(version);
  expect(stored.creditCards).toEqual([]);
  await waitFor(() => expect(add).toHaveFocus());
});
it("mantiene visibile il fallimento del salvataggio e consente di chiudere per verificare la richiesta", async () => {
  const send = vi.fn(async () => false);
  const view = render(
    <PaymentSettings
      state={stored}
      disabled={false}
      send={send}
      saveError="Esito non confermato"
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Aggiungi carta di credito" }));
  fireEvent.change(screen.getByLabelText("Nome carta"), { target: { value: "Carta" } });
  fireEvent.click(screen.getByRole("button", { name: "Salva carta" }));
  await waitFor(() =>
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent(
      "Esito non confermato",
    ),
  );
  view.rerender(
    <PaymentSettings state={stored} disabled={true} send={send} saveError="Esito non confermato" />,
  );
  expect(screen.getByLabelText("Nome carta")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Chiudi" })).not.toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Chiudi" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("il pagamento guidato di una ricorrenza su carta registra un acquisto, senza addebitare la banca", async () => {
  stored = { ...stored, onboarding: "draft" };
  run({
    type: "saveCreditCard",
    card: {
      id: "visa",
      name: "Visa",
      accountId: "bank",
      active: true,
      closingDay: 31,
      paymentDay: 15,
    },
    openingDebt: null,
  });
  run({
    type: "createRecurring",
    rule: {
      id: "netflix",
      description: "Netflix carta",
      accountId: "bank",
      cardId: "visa",
      fundId: null,
      firstDate: "2027-01-20",
      frequency: "yearly",
      amountCents: 1500,
    },
  });
  run({ type: "completeSetup" });
  route.pathname = "/";
  render(<Host view="operations" />);
  fireEvent.click(screen.getByRole("button", { name: "Registra pagamento" }));
  expect(screen.getByLabelText("Tipo")).toHaveValue("card_purchase");
  expect(screen.getByLabelText("Carta di credito")).toHaveValue("visa");
  fireEvent.click(screen.getByRole("button", { name: "Salva movimento" }));
  await waitFor(() => expect(stored.cardPurchases).toHaveLength(1));
  expect(stored.cardPurchases[0]).toMatchObject({
    cardId: "visa",
    recurringId: "netflix",
    occurrenceDate: "2027-01-20",
  });
  expect(stored.movements).toEqual([]);
  expect(accountBalanceCents(stored, "bank")).toBe(100000);
});
