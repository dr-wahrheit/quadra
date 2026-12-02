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
