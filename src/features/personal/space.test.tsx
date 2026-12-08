import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createWorkspace,
  applyFinanceCommand,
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
    fireEvent.change(screen.getByLabelText("Nome del conto"), {
      target: { value: "Conto personale" },
    });
    fireEvent.change(screen.getByLabelText("Saldo iniziale (€)"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva conto" }));
    await screen.findByText("Operazione da confermare");
    expect(screen.getByRole("button", { name: "Salva conto" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Verifica e riprova" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(mocks.save.mock.calls[0]?.[1]).toEqual(mocks.save.mock.calls[1]?.[1]);
    await screen.findByText("Conto personale");
    expect(workspace.accounts).toHaveLength(1);
  });
});
