import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { initialState } from "./model";
import { AccountDetail, type AccountSearch } from "./account-detail";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("./controller", () => ({ useFinanceDialogs: () => ({ modals: null }) }));
vi.mock("./context", () => ({
  useFinance: () => ({
    state: {
      ...initialState(),
      transactions: Array.from({ length: 200 }, (_, i) => ({
        id: String(i),
        description: `Spesa ${i}`,
        amount: 10,
        accountId: i === 199 ? "n26" : "mps",
        destinationId: null,
        fundId: null,
        date: "2026-11-25",
        kind: i === 0 ? "entrata" : "uscita",
        status: "confirmed",
        category: "Altro",
        origin: "manuale",
      })),
    },
  }),
}));
afterEach(cleanup);
function TestPage() {
  const [search, setSearch] = useState<AccountSearch>({
    q: "",
    kind: "",
    status: "",
    period: "",
    shown: 25,
  });
  return <AccountDetail accountId="mps" search={search} onSearch={setSearch} />;
}
it("gestisce 200 movimenti caricandoli a gruppi e applicando i filtri prima del limite", () => {
  render(<TestPage />);
  expect(screen.getByRole("status")).toHaveTextContent("25 di 199 movimenti");
  expect(screen.queryByText("Spesa 25")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mostra altri 25 movimenti" }));
  expect(screen.getByRole("status")).toHaveTextContent("50 di 199 movimenti");
  fireEvent.change(screen.getByLabelText("Cerca movimenti del conto"), {
    target: { value: "Spesa 198" },
  });
  expect(screen.getByText("Spesa 198")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("1 di 1 movimenti");
  fireEvent.change(screen.getByLabelText("Cerca movimenti del conto"), { target: { value: "" } });
  expect(screen.getByRole("status")).toHaveTextContent("25 di 199 movimenti");
  fireEvent.change(screen.getByLabelText("Filtra per tipo"), { target: { value: "entrata" } });
  expect(screen.getByRole("status")).toHaveTextContent("1 di 1 movimenti");
  fireEvent.change(screen.getByLabelText("Filtra per stato"), { target: { value: "pending" } });
  expect(screen.getByText("Nessun movimento")).toBeVisible();
});
