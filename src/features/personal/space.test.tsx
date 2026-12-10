import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createWorkspace,
  applyFinanceCommand,
  persistentAvailability,
  monthlyInstallmentDates,
  persistentFundBalanceCents,
  type PersistentWorkspace,
} from "../finance/persistence";
import { PersonalSpace } from "./space";
const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  signIn: vi.fn(),
  confirmSignIn: vi.fn(),
  signOut: vi.fn(),
  load: vi.fn(),
  save: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string } }) => unknown;
  }) => select({ location: { pathname: "/spazio" } }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("./client", () => ({
  configurePersonal: () => true,
  personalAuth: { ...mocks, resetPassword: vi.fn(), confirmResetPassword: vi.fn() },
  loadPersonal: mocks.load,
  savePersonal: mocks.save,
  createPersonal: vi.fn(),
  personalToday: () => "2026-12-02",
  parseEuroInput: (s: string) => Math.round(Number(s.replace(",", ".")) * 100),
  PersonalApiError: class extends Error {
    uncertain = true;
  },
}));
let workspace: PersistentWorkspace;
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  workspace = createWorkspace({ id: "personal", ownerId: "owner", startDate: "2026-12-02" });
  mocks.getCurrentUser.mockResolvedValue({ userId: "owner", username: "owner" });
  mocks.load.mockImplementation(async () => workspace);
  mocks.save.mockImplementation(async (owner, input) => {
    workspace = applyFinanceCommand(workspace, input, owner, "2026-12-02");
    return workspace;
  });
});
afterEach(cleanup);
describe("Primo utilizzo personale", () => {
  it("crea il salvadanaio con l’importo già accantonato in un solo salvataggio", async () => {
    workspace = applyFinanceCommand(
      workspace,
      {
        id: "account",
        workspaceId: workspace.id,
        expectedVersion: 0,
        operation: {
          type: "createAccount",
          account: {
            id: "a",
            name: "Test",
            short: "T",
            color: "mps",
            currency: "EUR",
            role: "operativo",
            access: "immediata",
            openingDate: workspace.startDate,
            openingBalanceCents: 10000,
          },
        },
      },
      "owner",
      "2026-12-02",
    );
    render(<PersonalSpace />);
    await screen.findByRole("heading", { name: "Configura il tuo spazio" });
    fireEvent.click(screen.getByRole("button", { name: "2. Salvadanai" }));
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi salvadanaio" }));
    fireEvent.change(screen.getByLabelText("Nome del salvadanaio"), {
      target: { value: "Biciclette" },
    });
    fireEvent.change(screen.getByLabelText("Importo già accantonato (€)", { exact: false }), {
      target: { value: "25,50" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Crea salvadanaio" }));
    await screen.findByText("Biciclette");
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(workspace.openingEntries[0]?.amountCents).toBe(2550);
    expect(workspace.openingEntries[0]?.fundId).toBe(workspace.funds[0]?.id);
    expect(screen.queryByRole("button", { name: "Salva accantonamento" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Modifica salvadanaio Biciclette" }));
    expect(screen.getByLabelText("Nome del salvadanaio")).toHaveValue("Biciclette");
    expect(screen.getByLabelText(/Importo già accantonato/)).toHaveValue("25.50");
    fireEvent.change(screen.getByLabelText("Nome del salvadanaio"), {
      target: { value: "Bici nuova" },
    });
    fireEvent.change(screen.getByLabelText(/Importo già accantonato/), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva modifiche" }));
    await screen.findByText("Bici nuova");
    expect(workspace.openingEntries[0]?.amountCents).toBe(3000);
    fireEvent.click(screen.getByRole("button", { name: "Rimuovi salvadanaio Bici nuova" }));
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(workspace.funds[0]?.archived).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Rimuovi salvadanaio Bici nuova" }));
    fireEvent.click(screen.getByRole("button", { name: "Conferma rimozione" }));
    await waitFor(() => expect(screen.queryByText("Bici nuova")).not.toBeInTheDocument());
    expect(workspace.funds[0]?.archived).toBe(true);
  });

  it("permette di annullare o salvare la data iniziale e chiarisce il ricaricamento", async () => {
    render(<PersonalSpace />);
    await screen.findByRole("heading", { name: "Situazione al 2 dicembre 2026" });
    expect(screen.getByRole("button", { name: "Ricarica dati" })).toHaveAttribute(
      "title",
      expect.stringContaining("cloud"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Modifica data" }));
    fireEvent.change(screen.getByLabelText("Data di partenza"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Modifica data" }));
    fireEvent.change(screen.getByLabelText("Data di partenza"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salva data" }));
    await screen.findByRole("heading", { name: "Situazione al 1 dicembre 2026" });
    expect(workspace.startDate).toBe("2026-12-01");
  });

  it("gestisce la password temporanea prima di caricare lo spazio", async () => {
    mocks.getCurrentUser.mockRejectedValueOnce(new Error("not signed in"));
    mocks.signIn.mockResolvedValue({
      isSignedIn: false,
      nextStep: { signInStep: "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED" },
    });
    mocks.confirmSignIn.mockResolvedValue({ isSignedIn: true, nextStep: { signInStep: "DONE" } });
    render(<PersonalSpace />);
    await screen.findByRole("heading", { name: "Accedi a Quadra" });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.invalid" } });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "temporary-test-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Accedi" }));
    await screen.findByRole("heading", { name: "Scegli la tua password" });
    expect(mocks.load).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Nuova password"), {
      target: { value: "new-test-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Conferma" }));
    await screen.findByRole("heading", { name: "Configura il tuo spazio" });
    expect(mocks.confirmSignIn).toHaveBeenCalledWith({ challengeResponse: "new-test-password" });
  });
  it("salva il conto in centesimi e non introduce conti della demo", async () => {
    render(<PersonalSpace />);
    await screen.findByRole("heading", { name: "Configura il tuo spazio" });
    expect(screen.queryByText("Satispay disponibile")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi conto" }));
    fireEvent.change(screen.getByLabelText("Nome del conto"), {
      target: { value: "Conto personale" },
    });
    fireEvent.change(screen.getByLabelText("Saldo iniziale (€)"), { target: { value: "1234,56" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva conto" }));
    await screen.findByText("Conto personale");
    expect(workspace.accounts[0]?.openingBalanceCents).toBe(123456);
    expect(workspace.accounts).toHaveLength(1);
  });
  it("precompila la modifica e richiede conferma prima della rimozione", async () => {
    workspace = applyFinanceCommand(
      workspace,
      {
        id: "initial",
        workspaceId: "personal",
        expectedVersion: 0,
        operation: {
          type: "createAccount",
          account: {
            id: "mps",
            name: "MPS",
            short: "M",
            color: "mps",
            currency: "EUR",
            role: "operativo",
            access: "differita",
            openingDate: "2026-12-02",
            openingBalanceCents: 12345,
          },
        },
      },
      "owner",
      "2026-12-02",
    );
    render(<PersonalSpace />);
    await screen.findByRole("heading", { name: "Configura il tuo spazio" });
    fireEvent.click(screen.getByRole("button", { name: "Modifica conto MPS" }));
    expect(screen.getByLabelText("Nome del conto")).toHaveValue("MPS");
    expect(screen.getByLabelText("Saldo iniziale (€)")).toHaveValue("123.45");
    expect(screen.getByLabelText("Disponibilità")).toHaveValue("differita");
    fireEvent.change(screen.getByLabelText("Nome del conto"), {
      target: { value: "MPS corretto" },
    });
    fireEvent.change(screen.getByLabelText("Saldo iniziale (€)"), { target: { value: "200,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva modifiche" }));
    await screen.findByRole("button", { name: "Modifica conto MPS corretto" });
    expect(workspace.accounts[0]?.openingBalanceCents).toBe(20050);
    expect(workspace.accounts).toHaveLength(1);
    const count = mocks.save.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Rimuovi conto MPS corretto" }));
    expect(mocks.save).toHaveBeenCalledTimes(count);
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(mocks.save).toHaveBeenCalledTimes(count);
    fireEvent.click(screen.getByRole("button", { name: "Rimuovi conto MPS corretto" }));
    fireEvent.click(screen.getByRole("button", { name: "Conferma rimozione" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Rimuovi conto MPS corretto" }),
      ).not.toBeInTheDocument(),
    );
    expect(workspace.accounts[0]?.archived).toBe(true);
    expect(screen.getByRole("button", { name: "Continua" })).toBeDisabled();
  });

  it("salva cento rate uguali da un modulo compatto e conserva le righe manuali al cambio modalità", async () => {
    workspace = applyFinanceCommand(
      workspace,
      {
        id: "account",
        workspaceId: workspace.id,
        expectedVersion: 0,
        operation: {
          type: "createAccount",
          account: {
            id: "a",
            name: "Test",
            short: "T",
            color: "mps",
            currency: "EUR",
            role: "operativo",
            access: "immediata",
            openingDate: workspace.startDate,
            openingBalanceCents: 1000000,
          },
        },
      },
      "owner",
      "2026-12-02",
    );
    render(<PersonalSpace />);
    await screen.findByRole("heading", { name: "Configura il tuo spazio" });
    fireEvent.click(screen.getByRole("button", { name: "3. Rate" }));
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi finanziamento" }));
    fireEvent.change(screen.getByLabelText("Finanziatore"), { target: { value: "Test" } });
    fireEvent.change(screen.getByLabelText("Descrizione"), { target: { value: "Finanziamento" } });
    fireEvent.change(screen.getByLabelText("Importo rata 1 (€)"), { target: { value: "99" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Rate tutte uguali" }));
    fireEvent.change(screen.getByLabelText("Numero di rate residue"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Importo di ogni rata (€)"), {
      target: { value: "12,50" },
    });
    fireEvent.change(screen.getByLabelText("Prima rata da pagare"), {
      target: { value: "2027-01-31" },
    });
    expect(screen.getByRole("status")).toHaveTextContent("100 rate mensili");
    expect(screen.queryByLabelText("Data rata 1")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Rate tutte uguali" }));
    expect(screen.getByLabelText("Importo rata 1 (€)")).toHaveValue("99");
    fireEvent.click(screen.getByRole("checkbox", { name: "Rate tutte uguali" }));
    expect(screen.getByLabelText("Numero di rate residue")).toHaveValue(100);
    fireEvent.click(screen.getByRole("button", { name: "Salva finanziamento" }));
    await screen.findByText("100 rate");
    const installments = workspace.liabilities[0]!.installments;
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(installments).toHaveLength(100);
    expect(new Set(installments.map((i) => i.id)).size).toBe(100);
    expect(installments.every((i) => i.amountCents === 1250)).toBe(true);
    expect(installments.slice(0, 3).map((i) => i.dueDate)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi finanziamento" }));
    expect(screen.getByRole("checkbox", { name: "Rate tutte uguali" })).not.toBeChecked();
  });
  it("registra rate con importi e date distinti tramite righe del modulo", async () => {
    workspace = applyFinanceCommand(
      workspace,
      {
        id: "initial",
        workspaceId: "personal",
        expectedVersion: 0,
        operation: {
          type: "createAccount",
          account: {
            id: "mps",
            name: "MPS",
            short: "M",
            color: "mps",
            currency: "EUR",
            role: "operativo",
            access: "immediata",
            openingDate: "2026-12-02",
            openingBalanceCents: 100000,
          },
        },
      },
      "owner",
      "2026-12-02",
    );
    render(<PersonalSpace />);
    await screen.findByRole("heading", { name: "Configura il tuo spazio" });
    fireEvent.click(screen.getByRole("button", { name: "3. Rate" }));
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi finanziamento" }));
    fireEvent.change(screen.getByLabelText("Finanziatore"), { target: { value: "Klarna" } });
    fireEvent.change(screen.getByLabelText("Descrizione"), { target: { value: "Acquisto" } });
    fireEvent.change(screen.getByLabelText("Data rata 1"), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText("Importo rata 1 (€)"), { target: { value: "100,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi rata" }));
    fireEvent.change(screen.getByLabelText("Data rata 2"), { target: { value: "2027-01-10" } });
    fireEvent.change(screen.getByLabelText("Importo rata 2 (€)"), { target: { value: "200" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva finanziamento" }));
    await screen.findByText("2 rate");
    expect(workspace.liabilities[0]?.installments.map((i) => [i.dueDate, i.amountCents])).toEqual([
      ["2026-12-10", 10050],
      ["2027-01-10", 20000],
    ]);
  });
  it("riusa il comando dopo un errore senza consentire un secondo inserimento", async () => {
    mocks.save.mockRejectedValueOnce(new Error("Esito non confermato"));
    render(<PersonalSpace />);
    await screen.findByRole("heading", { name: "Configura il tuo spazio" });
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi conto" }));
    fireEvent.change(screen.getByLabelText("Nome del conto"), {
      target: { value: "Conto personale" },
    });
    fireEvent.change(screen.getByLabelText("Saldo iniziale (€)"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva conto" }));
    await screen.findByText("Operazione da confermare");
    expect(screen.getByRole("button", { name: "Salva conto" })).toBeDisabled();
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent(
      "Esito non confermato",
    );
    fireEvent.click(screen.getByRole("button", { name: "Chiudi" }));
    fireEvent.click(screen.getByRole("button", { name: "Verifica e riprova" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(mocks.save.mock.calls[0]?.[1]).toEqual(mocks.save.mock.calls[1]?.[1]);
    await screen.findByText("Conto personale");
    expect(workspace.accounts).toHaveLength(1);
  });
});

it("mostra carte, conto di addebito e scadenze nel riepilogo senza un secondo conteggio", async () => {
  const operations = [
    {
      type: "createAccount" as const,
      account: {
        id: "bank",
        name: "Banca",
        short: "B",
        color: "mps" as const,
        currency: "EUR" as const,
        role: "operativo" as const,
        access: "immediata" as const,
        openingDate: workspace.startDate,
        openingBalanceCents: 10000,
      },
    },
    {
      type: "saveCreditCard" as const,
      card: {
        id: "card",
        name: "Carta personale",
        accountId: "bank",
        closingDay: 31,
        paymentDay: 15,
        active: true,
      },
      openingDebt: null,
      openingDebts: [
        { id: "closed", period: "closed" as const, amountCents: 1000, dueDate: "2026-12-15" },
        { id: "current", period: "current" as const, amountCents: 500, dueDate: "2027-01-15" },
      ],
    },
  ];
  for (const operation of operations)
    workspace = applyFinanceCommand(
      workspace,
      {
        id: `summary-${workspace.version}`,
        workspaceId: workspace.id,
        expectedVersion: workspace.version,
        operation,
      },
      "owner",
      "2026-12-02",
    );
  const before = persistentAvailability(workspace, "2026-12-02");
  render(<PersonalSpace />);
  fireEvent.click(await screen.findByRole("button", { name: "5. Riepilogo" }));
  const cards = screen.getByRole("region", { name: "Riepilogo carte di credito" });
  expect(within(cards).getByRole("heading", { name: "Carta personale" })).toBeInTheDocument();
  expect(within(cards).getByText("Addebito su Banca")).toBeInTheDocument();
  expect(within(cards).getByText("Addebito 15/12/2026")).toBeInTheDocument();
  expect(within(cards).getByText("Addebito 15/01/2027")).toBeInTheDocument();
  expect(within(cards).getByText(/15,00/)).toBeInTheDocument();
  expect(persistentAvailability(workspace, "2026-12-02")).toEqual(before);
  expect(before).toMatchObject({
    operatingFreeCents: 8500,
    netWorthCents: 8500,
    cardDebtCents: 1500,
  });
  expect(mocks.save).not.toHaveBeenCalled();
});

it("riepiloga il finanziamento e mostra il piano solo su richiesta, 25 rate alla volta", async () => {
  const operations = [
    {
      type: "createAccount" as const,
      account: {
        id: "bank",
        name: "Banca",
        short: "B",
        color: "mps" as const,
        currency: "EUR" as const,
        role: "operativo" as const,
        access: "immediata" as const,
        openingDate: workspace.startDate,
        openingBalanceCents: 100000,
      },
    },
    {
      type: "createLiability" as const,
      liability: {
        id: "loan",
        provider: "Klarna",
        description: "Prestito bici",
        installments: monthlyInstallmentDates("2026-12-10", 100).map((dueDate, index) => ({
          id: `i-${index}`,
          dueDate,
          amountCents: 100,
          accountId: "bank",
          fundId: null,
        })),
      },
    },
  ];
  for (const operation of operations)
    workspace = applyFinanceCommand(
      workspace,
      {
        id: `loan-summary-${workspace.version}`,
        workspaceId: workspace.id,
        expectedVersion: workspace.version,
        operation,
      },
      "owner",
      "2026-12-02",
    );
  const before = persistentAvailability(workspace, "2026-12-02");
  render(<PersonalSpace />);
  fireEvent.click(await screen.findByRole("button", { name: "5. Riepilogo" }));
  const region = screen.getByRole("region", { name: "Riepilogo finanziamenti" });
  const loan = within(region).getByRole("article", { name: "Prestito bici" });
  expect(within(loan).getByText("Klarna")).toBeInTheDocument();
  expect(within(loan).getByText("100 rate residue")).toBeInTheDocument();
  expect(within(loan).getByText("Addebito su Banca")).toBeInTheDocument();
  expect(within(loan).getByText(/Prossima rata: 1,00.*10\/12\/2026/)).toBeInTheDocument();
  expect(
    within(loan).queryByRole("region", { name: "Piano rate Prestito bici" }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(loan).getByRole("button", { name: "Mostra piano rate" }));
  const plan = within(loan).getByRole("region", { name: "Piano rate Prestito bici" });
  expect(within(plan).getAllByRole("listitem")).toHaveLength(25);
  fireEvent.click(within(plan).getByRole("button", { name: "Mostra altre 25 rate" }));
  expect(within(plan).getAllByRole("listitem")).toHaveLength(50);
  fireEvent.click(within(loan).getByRole("button", { name: "Nascondi piano rate" }));
  expect(
    within(loan).queryByRole("region", { name: "Piano rate Prestito bici" }),
  ).not.toBeInTheDocument();
  expect(persistentAvailability(workspace, "2026-12-02")).toEqual(before);
  expect(mocks.save).not.toHaveBeenCalled();
});

it("salva quota e salvadanaio insieme senza accantonare durante il setup", async () => {
  workspace = applyFinanceCommand(
    workspace,
    {
      id: "fund-bank",
      workspaceId: workspace.id,
      expectedVersion: workspace.version,
      operation: {
        type: "createAccount",
        account: {
          id: "bank",
          name: "Banca",
          short: "B",
          color: "mps",
          currency: "EUR",
          role: "operativo",
          access: "immediata",
          openingDate: workspace.startDate,
          openingBalanceCents: 10000,
        },
      },
    },
    "owner",
    "2026-12-02",
  );
  render(<PersonalSpace />);
  fireEvent.click(await screen.findByRole("button", { name: "2. Salvadanai" }));
  fireEvent.click(screen.getByRole("button", { name: "Aggiungi salvadanaio" }));
  fireEvent.change(screen.getByLabelText("Nome del salvadanaio"), {
    target: { value: "Gas automatico" },
  });
  fireEvent.change(screen.getByLabelText(/Importo già accantonato/), {
    target: { value: "10" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Accantonamento automatico" }));
  fireEvent.change(screen.getByLabelText("Quota periodica (€)"), { target: { value: "35" } });
  fireEvent.change(screen.getByLabelText("Frequenza quota"), { target: { value: "weekly" } });
  fireEvent.change(screen.getByLabelText("Prima quota automatica"), {
    target: { value: "2026-12-05" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Crea salvadanaio" }));
  await screen.findByText("Gas automatico");
  expect(workspace.fundContributionRules[0]).toMatchObject({
    amountCents: 3500,
    frequency: "weekly",
    firstDate: "2026-12-05",
  });
  expect(workspace.fundEntries).toEqual([]);
  expect(persistentFundBalanceCents(workspace, workspace.funds[0]!.id)).toBe(1000);
  expect(mocks.save).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Aggiungi salvadanaio" }));
  expect(screen.getByRole("checkbox", { name: "Accantonamento automatico" })).not.toBeChecked();
});
it("accantona all’apertura e non duplica la quota riaprendo lo spazio", async () => {
  workspace = createWorkspace({ id: "personal", ownerId: "owner", startDate: "2026-12-01" });
  const operations = [
    {
      type: "createAccount" as const,
      account: {
        id: "bank",
        name: "Banca",
        short: "B",
        color: "mps" as const,
        currency: "EUR" as const,
        role: "operativo" as const,
        access: "immediata" as const,
        openingDate: workspace.startDate,
        openingBalanceCents: 10000,
      },
    },
    {
      type: "createFund" as const,
      fund: {
        id: "gas",
        name: "Gas",
        role: "operativo" as const,
        targetCents: 0,
        targetDate: null,
      },
      contributionPlan: {
        id: "plan",
        amountCents: 3500,
        frequency: "monthly" as const,
        firstDate: "2026-12-02",
      },
    },
    { type: "completeSetup" as const },
  ];
  for (const operation of operations)
    workspace = applyFinanceCommand(
      workspace,
      {
        id: `opening-${workspace.version}`,
        workspaceId: workspace.id,
        expectedVersion: workspace.version,
        operation,
      },
      "owner",
      "2026-12-01",
    );
  const first = render(<PersonalSpace />);
  await waitFor(() => expect(workspace.fundEntries).toHaveLength(1));
  expect(workspace.fundEntries[0]).toMatchObject({
    amountCents: 3500,
    scheduledDate: "2026-12-02",
    date: "2026-12-02",
  });
  await waitFor(() =>
    expect(screen.queryByText("Operazione da confermare")).not.toBeInTheDocument(),
  );
  first.unmount();
  render(<PersonalSpace />);
  await screen.findByRole("heading", { name: "Il tuo denaro, oggi", level: 1 });
  expect(workspace.fundEntries).toHaveLength(1);
  expect(mocks.save).toHaveBeenCalledTimes(1);
});

it("apre il conto su richiesta e annulla senza salvare, ripristinando il focus", async () => {
  render(<PersonalSpace />);
  const add = await screen.findByRole("button", { name: "Aggiungi conto" });
  expect(screen.queryByLabelText("Nome del conto")).not.toBeInTheDocument();
  fireEvent.click(add);
  const dialog = screen.getByRole("dialog", { name: "Nuovo conto" });
  fireEvent.change(within(dialog).getByLabelText("Nome del conto"), {
    target: { value: "Non salvato" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Annulla" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await waitFor(() => expect(add).toHaveFocus());
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(add);
  expect(screen.getByLabelText("Nome del conto")).toHaveValue("");
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("crea un abbonamento annuale dalla modale e annulla senza salvare", async () => {
  workspace = applyFinanceCommand(
    workspace,
    {
      id: "account",
      workspaceId: workspace.id,
      expectedVersion: 0,
      operation: {
        type: "createAccount",
        account: {
          id: "a",
          name: "Banca",
          short: "B",
          color: "mps",
          currency: "EUR",
          role: "operativo",
          access: "immediata",
          openingDate: workspace.startDate,
          openingBalanceCents: 100000,
        },
      },
    },
    "owner",
    "2026-12-02",
  );
  render(<PersonalSpace />);
  fireEvent.click(await screen.findByRole("button", { name: "4. Ricorrenze" }));
  expect(screen.queryByLabelText("Descrizione")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Aggiungi ricorrenza" }));
  fireEvent.change(screen.getByLabelText("Descrizione"), { target: { value: "Da scartare" } });
  fireEvent.click(screen.getByRole("button", { name: "Chiudi senza salvare" }));
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Aggiungi ricorrenza" }));
  expect(screen.getByLabelText("Descrizione")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Descrizione"), {
    target: { value: "Abbonamento annuale" },
  });
  fireEvent.change(screen.getByLabelText("Frequenza", { exact: true }), {
    target: { value: "yearly" },
  });
  fireEvent.change(screen.getByLabelText("Importo per scadenza (€)"), { target: { value: "120" } });
  fireEvent.change(screen.getByLabelText("Prima scadenza"), { target: { value: "2027-01-15" } });
  fireEvent.click(screen.getByRole("button", { name: "Salva ricorrenza" }));
  await screen.findByText("Abbonamento annuale");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(workspace.recurringRules[0]).toMatchObject({ frequency: "yearly", amountCents: 12000 });
  expect(screen.getByText("Ogni anno il 15 gennaio")).toBeInTheDocument();
});

it("modifica il finanziamento in modale e richiede conferma per eliminarlo", async () => {
  workspace = applyFinanceCommand(
    workspace,
    {
      id: "loan-account",
      workspaceId: workspace.id,
      expectedVersion: workspace.version,
      operation: {
        type: "createAccount",
        account: {
          id: "a",
          name: "Banca",
          short: "B",
          color: "mps",
          currency: "EUR",
          role: "operativo",
          access: "immediata",
          openingDate: workspace.startDate,
          openingBalanceCents: 100000,
        },
      },
    },
    "owner",
    "2026-12-02",
  );
  workspace = applyFinanceCommand(
    workspace,
    {
      id: "loan-create",
      workspaceId: workspace.id,
      expectedVersion: workspace.version,
      operation: {
        type: "createLiability",
        liability: {
          id: "loan",
          provider: "Klarna",
          description: "Acquisto",
          installments: [
            { id: "i1", amountCents: 5000, dueDate: "2026-12-10", accountId: "a", fundId: null },
            { id: "i2", amountCents: 6000, dueDate: "2027-01-15", accountId: "a", fundId: null },
          ],
        },
      },
    },
    "owner",
    "2026-12-02",
  );
  render(<PersonalSpace />);
  fireEvent.click(await screen.findByRole("button", { name: "3. Rate" }));
  fireEvent.click(screen.getByRole("button", { name: "Modifica finanziamento Acquisto" }));
  expect(screen.getByRole("dialog", { name: "Modifica Acquisto" })).toBeInTheDocument();
  expect(screen.getByLabelText("Finanziatore")).toHaveValue("Klarna");
  expect(screen.getByLabelText("Importo rata 2 (€)")).toHaveValue("60.00");
  fireEvent.change(screen.getByLabelText("Descrizione"), { target: { value: "Computer" } });
  fireEvent.change(screen.getByLabelText("Importo rata 1 (€)"), { target: { value: "55" } });
  fireEvent.click(screen.getByRole("button", { name: "Salva modifiche" }));
  await screen.findByText("Computer");
  expect(workspace.liabilities).toHaveLength(1);
  expect(workspace.liabilities[0]?.installments.map((i) => [i.id, i.amountCents])).toEqual([
    ["i1", 5500],
    ["i2", 6000],
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Elimina finanziamento Computer" }));
  expect(screen.getByRole("button", { name: "Conferma eliminazione" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Chiudi senza salvare" }));
  expect(workspace.liabilities[0]?.archived).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Elimina finanziamento Computer" }));
  fireEvent.click(screen.getByRole("button", { name: "Conferma eliminazione" }));
  await waitFor(() => expect(workspace.liabilities[0]?.archived).toBe(true));
  expect(
    screen.queryByRole("button", { name: "Modifica finanziamento Computer" }),
  ).not.toBeInTheDocument();
  expect(workspace.accounts[0]?.openingBalanceCents).toBe(100000);
  expect(persistentAvailability(workspace, "2026-12-02").debtCents).toBe(0);
});

it("precompila la ricorrenza annuale, salva le modifiche e conferma l’eliminazione", async () => {
  workspace = applyFinanceCommand(
    workspace,
    {
      id: "rec-account",
      workspaceId: workspace.id,
      expectedVersion: workspace.version,
      operation: {
        type: "createAccount",
        account: {
          id: "a",
          name: "Banca",
          short: "B",
          color: "mps",
          currency: "EUR",
          role: "operativo",
          access: "immediata",
          openingDate: workspace.startDate,
          openingBalanceCents: 100000,
        },
      },
    },
    "owner",
    "2026-12-02",
  );
  workspace = applyFinanceCommand(
    workspace,
    {
      id: "rec-fund",
      workspaceId: workspace.id,
      expectedVersion: workspace.version,
      operation: {
        type: "createFund",
        fund: { id: "f", name: "Abbonamenti", role: "operativo", targetCents: 0, targetDate: null },
      },
    },
    "owner",
    "2026-12-02",
  );
  workspace = applyFinanceCommand(
    workspace,
    {
      id: "rec-create",
      workspaceId: workspace.id,
      expectedVersion: workspace.version,
      operation: {
        type: "createRecurring",
        rule: {
          id: "subscription",
          description: "Abbonamento",
          amountCents: 9900,
          frequency: "yearly",
          accountId: "a",
          fundId: "f",
          firstDate: "2027-01-15",
        },
      },
    },
    "owner",
    "2026-12-02",
  );
  render(<PersonalSpace />);
  fireEvent.click(await screen.findByRole("button", { name: "4. Ricorrenze" }));
  fireEvent.click(screen.getByRole("button", { name: "Modifica ricorrenza Abbonamento" }));
  expect(screen.getByLabelText("Frequenza", { exact: true })).toHaveValue("yearly");
  expect(screen.getByLabelText("Prima scadenza")).toHaveValue("2027-01-15");
  expect(screen.getByLabelText("Importo per scadenza (€)")).toHaveValue("99.00");
  expect(screen.getByLabelText("Salvadanaio di copertura")).toHaveValue("f");
  fireEvent.change(screen.getByLabelText("Descrizione"), { target: { value: "Netflix" } });
  fireEvent.change(screen.getByLabelText("Frequenza", { exact: true }), {
    target: { value: "monthly" },
  });
  fireEvent.change(screen.getByLabelText("Importo per scadenza (€)"), { target: { value: "15" } });
  fireEvent.click(screen.getByRole("button", { name: "Salva modifiche" }));
  await screen.findByText("Netflix");
  expect(workspace.recurringRules).toHaveLength(1);
  expect(workspace.recurringRules[0]).toMatchObject({
    id: "subscription",
    frequency: "monthly",
    amountCents: 1500,
    fundId: "f",
  });
  fireEvent.click(screen.getByRole("button", { name: "Elimina ricorrenza Netflix" }));
  fireEvent.click(screen.getByRole("button", { name: "Chiudi senza salvare" }));
  expect(workspace.recurringRules[0]?.archived).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Elimina ricorrenza Netflix" }));
  fireEvent.click(screen.getByRole("button", { name: "Conferma eliminazione" }));
  await waitFor(() => expect(workspace.recurringRules[0]?.archived).toBe(true));
  expect(
    screen.queryByRole("button", { name: "Modifica ricorrenza Netflix" }),
  ).not.toBeInTheDocument();
  expect(workspace.accounts[0]?.openingBalanceCents).toBe(100000);
});

it("sceglie una carta attiva per la ricorrenza e la mantiene nella modifica", async () => {
  const send = (operation: import("../finance/persistence").FinanceCommand["operation"]) => {
    workspace = applyFinanceCommand(
      workspace,
      {
        id: crypto.randomUUID(),
        workspaceId: workspace.id,
        expectedVersion: workspace.version,
        operation,
      },
      "owner",
      "2026-12-02",
    );
  };
  send({
    type: "createAccount",
    account: {
      id: "bank",
      name: "Banca",
      short: "B",
      color: "mps",
      currency: "EUR",
      role: "operativo",
      access: "immediata",
      openingDate: workspace.startDate,
      openingBalanceCents: 100000,
    },
  });
  send({
    type: "saveCreditCard",
    card: {
      id: "visa",
      name: "Visa personale",
      accountId: "bank",
      active: true,
      closingDay: 31,
      paymentDay: 15,
    },
    openingDebt: null,
  });
  send({
    type: "saveCreditCard",
    card: {
      id: "old",
      name: "Carta vecchia",
      accountId: "bank",
      active: false,
      closingDay: 31,
      paymentDay: 15,
    },
    openingDebt: null,
  });
  render(<PersonalSpace />);
  fireEvent.click(await screen.findByRole("button", { name: "4. Ricorrenze" }));
  fireEvent.click(screen.getByRole("button", { name: "Aggiungi ricorrenza" }));
  expect(screen.queryByRole("option", { name: "Carta vecchia" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Metodo di pagamento", { exact: false }), {
    target: { value: "card:visa" },
  });
  fireEvent.change(screen.getByLabelText("Descrizione"), { target: { value: "Netflix carta" } });
  fireEvent.change(screen.getByLabelText("Importo per scadenza (€)"), { target: { value: "15" } });
  fireEvent.change(screen.getByLabelText("Prima scadenza"), { target: { value: "2026-12-10" } });
  fireEvent.click(screen.getByRole("button", { name: "Salva ricorrenza" }));
  await screen.findByText("Netflix carta");
  expect(workspace.recurringRules[0]).toMatchObject({ accountId: "bank", cardId: "visa" });
  fireEvent.click(screen.getByRole("button", { name: "Modifica ricorrenza Netflix carta" }));
  expect(screen.getByLabelText("Metodo di pagamento", { exact: false })).toHaveValue("card:visa");
});
