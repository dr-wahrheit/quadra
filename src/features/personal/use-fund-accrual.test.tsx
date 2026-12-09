import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useFundAccrual } from "./use-fund-accrual";
import {
  applyFinanceCommand,
  createWorkspace,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
import { commandQueue } from "./command-queue";
const clock = vi.hoisted(() => ({ today: "2026-12-09" }));
vi.mock("./client", () => ({ personalToday: () => clock.today }));
let s: PersistentWorkspace;
let sequence = 0;
function run(operation: FinanceCommand["operation"]) {
  s = applyFinanceCommand(
    s,
    { id: `hook-${++sequence}`, workspaceId: s.id, expectedVersion: s.version, operation },
    "owner",
    "2026-12-01",
  );
}
function props() {
  return {
    state: s,
    loading: false,
    busy: false,
    pending: null as FinanceCommand | null,
    lock: { current: false },
    owner: "owner",
    execute: vi.fn(async (_command: FinanceCommand) => true),
    refresh: vi.fn(async () => {}),
  };
}
beforeEach(() => {
  clock.today = "2026-12-09";
  sessionStorage.clear();
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  s = createWorkspace({ id: "w", ownerId: "owner", startDate: "2026-12-01" });
  run({
    type: "createAccount",
    account: {
      id: "bank",
      name: "Banca",
      short: "B",
      color: "mps",
      currency: "EUR",
      role: "operativo",
      access: "immediata",
      openingDate: s.startDate,
      openingBalanceCents: 10000,
    },
  });
  run({
    type: "createFund",
    fund: { id: "f", name: "Gas", role: "operativo", targetCents: 0, targetDate: null },
    contributionPlan: { id: "p", amountCents: 3500, frequency: "monthly", firstDate: "2026-12-05" },
  });
  run({ type: "completeSetup" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe("Sincronizzazione quote all’uso dell’app", () => {
  it("avvia una volta il comando e non ripete tentativi sulla stessa versione", async () => {
    const p = props();
    const { rerender } = renderHook((input) => useFundAccrual(input), { initialProps: p });
    await waitFor(() => expect(p.execute).toHaveBeenCalledTimes(1));
    expect(p.execute.mock.calls[0]?.[0]).toMatchObject({
      expectedVersion: s.version,
      operation: { type: "accrueFundContributions" },
    });
    rerender({ ...p, state: { ...s } });
    expect(p.execute).toHaveBeenCalledTimes(1);
  });
  it("non esegue scritture quando c’è una richiesta in sospeso o la copertura non basta", () => {
    const p = props();
    p.pending = {
      id: "pending",
      workspaceId: s.id,
      expectedVersion: s.version,
      operation: { type: "accrueFundContributions" },
    };
    const { unmount } = renderHook(() => useFundAccrual(p));
    expect(p.execute).not.toHaveBeenCalled();
    unmount();
    const poor = props();
    poor.state = { ...s, accounts: s.accounts.map((a) => ({ ...a, openingBalanceCents: 100 })) };
    renderHook(() => useFundAccrual(poor));
    expect(poor.execute).not.toHaveBeenCalled();
  });
  it("rilegge i dati al ritorno e non interrompe un comando non confermato", async () => {
    const p = props();
    const { rerender } = renderHook((input) => useFundAccrual(input), { initialProps: p });
    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(p.refresh).toHaveBeenCalledTimes(1));
    rerender({
      ...p,
      pending: {
        id: "pending",
        workspaceId: s.id,
        expectedVersion: s.version,
        operation: { type: "accrueFundContributions" },
      },
    });
    act(() => window.dispatchEvent(new Event("focus")));
    expect(p.refresh).toHaveBeenCalledTimes(1);
  });
  it("controlla il cambio di giorno mentre l’app rimane aperta", async () => {
    vi.useFakeTimers();
    clock.today = "2026-12-04";
    const p = props();
    renderHook(() => useFundAccrual(p));
    expect(p.execute).not.toHaveBeenCalled();
    clock.today = "2026-12-05";
    await act(async () => {
      vi.advanceTimersByTime(60000);
      await Promise.resolve();
    });
    expect(p.refresh).toHaveBeenCalledTimes(1);
    expect(p.execute).toHaveBeenCalledTimes(1);
  });
  it("mantiene il comando originale quando la risposta è incerta", async () => {
    const p = props();
    p.execute = vi.fn(async (command: FinanceCommand) => {
      commandQueue("owner").write(command);
      return false;
    });
    renderHook(() => useFundAccrual(p));
    await waitFor(() => expect(p.execute).toHaveBeenCalledTimes(1));
    expect(commandQueue("owner").read()?.operation.type).toBe("accrueFundContributions");
    expect(p.refresh).not.toHaveBeenCalled();
  });
});
