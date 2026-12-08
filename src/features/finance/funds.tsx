import { ArrowRight, Plus, ShieldCheck, Shapes, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFinance } from "./context";
import { useFinanceDialogs } from "./controller";
import { euro, fundBalance, shortDate, totals } from "./model";
import { fundIcons, FundProgress, PageHeading } from "./shared";
export function Funds() {
  const { state } = useFinance();
  const t = totals(state);
  const dialogs = useFinanceDialogs();
  return (
    <>
      <PageHeading
        title="Ogni euro, uno scopo."
        subtitle="I salvadanai sono destinazioni virtuali: il denaro resta nei tuoi conti."
      />
      <div className="big-stat-row">
        <div>
          <span className="eyebrow">
            <Shapes size={13} />
            Totale destinato
          </span>
          <strong className="amount">{euro(t.fundsOperating + t.fundsReserve)}</strong>
        </div>
        <div>
          <span className="eyebrow">
            <Wallet size={13} />
            Dai conti per le spese
          </span>
          <strong className="amount">{euro(t.fundsOperating)}</strong>
        </div>
        <div>
          <span className="eyebrow">
            <ShieldCheck size={13} />
            Dai risparmi
          </span>
          <strong className="amount">{euro(t.fundsReserve)}</strong>
        </div>
      </div>
      <div className="full-funds">
        {state.funds.map((fund) => {
          const balance = fundBalance(state, fund.id);
          const Icon = fundIcons[fund.icon] ?? Wallet;
          return (
            <article className={`fund-card fund-${fund.id}`} key={fund.id}>
              <div className="fund-card-header">
                <span className="fund-icon">
                  <Icon size={19} />
                </span>
                <div>
                  <h3>{fund.name}</h3>
                  <span className="text-[10px] text-muted-foreground">
                    {fund.role === "operativo"
                      ? "Coperto dai conti per le spese"
                      : "Coperto dai risparmi"}
                  </span>
                </div>
              </div>
              <div>
                <strong className="amount">{euro(balance)}</strong>
                <span className="text-xs text-muted-foreground"> / {euro(fund.target)}</span>
              </div>
              <FundProgress fund={fund} balance={balance} />
              <div className="fund-foot">
                <span>
                  Obiettivo {shortDate(fund.date)} {fund.date.slice(0, 4)}
                </span>
                <span>{euro(fund.contribution)} / mese previsti</span>
              </div>
              <div className="fund-card-actions">
                <Button variant="outline" size="sm" onClick={() => dialogs.openFund(fund.id)}>
                  <Plus size={12} />
                  Gestisci
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    dialogs.openMovement({
                      fundId: fund.id,
                      accountId: fund.role === "operativo" ? "mps" : "santander",
                    })
                  }
                >
                  Usa per una spesa
                  <ArrowRight size={12} />
                </Button>
              </div>
            </article>
          );
        })}
      </div>
      {dialogs.modals}
    </>
  );
}
