import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FinanceProvider, useFinance } from "./context";
import { MovementDialog, ReserveTransferDialog } from "./dialogs";
import { totals } from "./model";

afterEach(cleanup);
function StateProbe() {
  const { state } = useFinance();
  return (
    <output data-testid="finance-state">
      {JSON.stringify({
        free: totals(state).free,
        net: totals(state).netWorth,
        recurring: totals(state).recurringUncovered,
        transaction: state.transactions[0],
        transfer: state.reserveTransfers[0],
      })}
    </output>
  );
}
describe("Registrazioni guidate dalla UI", () => {
  it("collega una spesa manuale alla ricorrenza senza sottrarla due volte", () => {
    const closed = vi.fn();
    render(
      <FinanceProvider>
        <StateProbe />
        <MovementDialog open onClose={closed} />
      </FinanceProvider>,
    );
    fireEvent.change(screen.getByLabelText("Scadenza collegata (facoltativa)"), {
      target: { value: "streaming-monthly:2026-12-05" },
    });
    expect(screen.getByLabelText("Importo (€)")).toHaveValue("12,99");
    expect(screen.getByLabelText("Conto")).toHaveValue("n26");
    fireEvent.click(screen.getByRole("button", { name: "Registra movimento" }));
    const result = JSON.parse(screen.getByTestId("finance-state").textContent!);
    expect(closed).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      free: 2137.01,
      recurring: 0,
      net: 8207.01,
      transaction: {
        recurringId: "streaming-monthly",
        occurrenceDate: "2026-12-05",
        amount: 12.99,
      },
    });
  });
  it("conserva la data di arrivo prevista senza anticipare l’accredito", () => {
    const closed = vi.fn();
    render(
      <FinanceProvider>
        <StateProbe />
        <ReserveTransferDialog accountId="satispay-reserve" onClose={closed} />
      </FinanceProvider>,
    );
    fireEvent.change(screen.getByLabelText("Importo da prelevare (€)"), {
      target: { value: "100" },
    });
    fireEvent.change(screen.getByLabelText("Arrivo previsto (facoltativo)"), {
      target: { value: "2026-11-30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Annota richiesta di prelievo" }));
    const result = JSON.parse(screen.getByTestId("finance-state").textContent!);
    expect(closed).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      free: 2137.01,
      net: 8220,
      transfer: {
        amount: 100,
        expectedDate: "2026-11-30",
        status: "requested",
        destinationId: "mps",
      },
    });
  });
});
