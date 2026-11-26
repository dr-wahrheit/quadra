import { Button } from "@/components/ui/button";
import { Clock3, ShieldCheck, Wallet } from "lucide-react";
import { useFinance } from "./context";
import { useFinanceDialogs } from "./controller";
import { euro, totals } from "./model";
import { AccountCard, PageHeading, SectionHeading, ReserveTransferList } from "./shared";
export function Accounts() {
  const { state } = useFinance();
  const t = totals(state);
  const dialogs = useFinanceDialogs();
  return (
    <>
      <PageHeading
        title="I tuoi conti"
        subtitle="Dove si trova il denaro. Ruolo e accessibilità restano distinti."
        onAdd={() => dialogs.openMovement()}
      >
        <Button variant="outline" onClick={() => dialogs.openReserveTransfer()}>
          Preleva dalla riserva
        </Button>
      </PageHeading>
      <div className="big-stat-row">
        <div>
          <span className="eyebrow">
            <Wallet size={13} />
            Nei conti e in viaggio
          </span>
          <strong className="amount">{euro(t.assets)}</strong>
        </div>
        <div>
          <span className="eyebrow">
            <ShieldCheck size={13} />
            In riserva
          </span>
          <strong className="amount">{euro(t.reserve)}</strong>
        </div>
        <div>
          <span className="eyebrow">
            <Clock3 size={13} />
            Accessibili subito
          </span>
          <strong className="amount">{euro(t.immediate)}</strong>
        </div>
      </div>
      <ReserveTransferList />
      <SectionHeading title="Conti per le spese" count={euro(t.operating)} />
      <div className="accounts-grid">
        {state.accounts
          .filter((a) => a.role === "operativo")
          .map((a) => (
            <AccountCard key={a.id} account={a} onClick={() => dialogs.openAccount(a.id)} />
          ))}
      </div>
      <SectionHeading title="Risparmi tenuti da parte" count={euro(t.reserve)} />
      <div className="accounts-grid">
        {state.accounts
          .filter((a) => a.role === "riserva")
          .map((a) => (
            <AccountCard key={a.id} account={a} onClick={() => dialogs.openAccount(a.id)} />
          ))}
      </div>
      <div className="verify-banner">
        <Clock3 size={18} />
        <p>
          Disponibilità differita nella configurazione demo.
          <span>
            Tempi e condizioni effettivi vanno verificati per ciascun conto. La riserva non è
            necessariamente vincolata.
          </span>
        </p>
      </div>
      <SectionHeading title="Saldi attendibili" to="/verifica" link="Verifica un conto" />
      <p className="text-xs text-muted-foreground">
        {state.accounts.filter((a) => a.verified).length} conti verificati su{" "}
        {state.accounts.length}. Il saldo registrato non viene mai corretto senza conferma.
      </p>
      {dialogs.modals}
    </>
  );
}
