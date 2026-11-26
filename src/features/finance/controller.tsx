import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AccountDialog,
  FundDialog,
  InstallmentDialog,
  MovementDialog,
  ReserveTransferDialog,
} from "./dialogs";
import { useFinance } from "./context";
import type { MovementInput } from "./model";
type MovementOptions = {
  accountId?: string;
  fundId?: string;
  kind?: MovementInput["kind"];
  initialAmount?: string;
  initialDescription?: string;
  recurringId?: string;
  occurrenceDate?: string;
};
export function useFinanceDialogs() {
  const { state } = useFinance();
  const navigate = useNavigate();
  const [movement, setMovement] = useState<MovementOptions | null>(null);
  const [fundId, setFundId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [installments, setInstallments] = useState(false);
  const [reserveSource, setReserveSource] = useState<string | null>(null);
  const modals = (
    <>
      {movement && <MovementDialog open {...movement} onClose={() => setMovement(null)} />}
      {fundId && (
        <FundDialog
          key={fundId}
          fund={state.funds.find((f) => f.id === fundId) ?? null}
          onClose={() => setFundId(null)}
        />
      )}
      {accountId && (
        <AccountDialog
          key={accountId}
          account={state.accounts.find((a) => a.id === accountId) ?? null}
          onClose={() => setAccountId(null)}
        />
      )}
      {reserveSource !== null && (
        <ReserveTransferDialog accountId={reserveSource} onClose={() => setReserveSource(null)} />
      )}
      <InstallmentDialog open={installments} onClose={() => setInstallments(false)} />
    </>
  );
  return {
    modals,
    openMovement: (options: MovementOptions = {}) => setMovement(options),
    openFund: (id: string) => setFundId(id),
    openAccount: (id: string) =>
      void navigate({
        to: "/conti/$accountId",
        params: { accountId: id },
        search: { q: "", kind: "", status: "", period: "", shown: 25 },
      }),
    editAccount: (id: string) => setAccountId(id),
    openInstallments: () => setInstallments(true),
    openReserveTransfer: (id = "") => setReserveSource(id),
  };
}
