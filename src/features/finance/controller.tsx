import { useState } from "react";
import { AccountDialog, FundDialog, InstallmentDialog, MovementDialog } from "./dialogs";
import { useFinance } from "./context";
import type { MovementInput } from "./model";
type MovementOptions = {
  accountId?: string;
  fundId?: string;
  kind?: MovementInput["kind"];
  initialAmount?: string;
  initialDescription?: string;
};
export function useFinanceDialogs() {
  const { state } = useFinance();
  const [movement, setMovement] = useState<MovementOptions | null>(null);
  const [fundId, setFundId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [installments, setInstallments] = useState(false);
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
          onMovement={(id, kind) => {
            setAccountId(null);
            setMovement({ accountId: id, kind });
          }}
        />
      )}
      <InstallmentDialog open={installments} onClose={() => setInstallments(false)} />
    </>
  );
  return {
    modals,
    openMovement: (options: MovementOptions = {}) => setMovement(options),
    openFund: (id: string) => setFundId(id),
    openAccount: (id: string) => setAccountId(id),
    openInstallments: () => setInstallments(true),
  };
}
