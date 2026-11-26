import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  CircleHelp,
  Clock3,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFinance } from "./context";
import { useFinanceDialogs } from "./controller";
import { euro, totals } from "./model";
import { AccountCard, PageHeading, SectionHeading, FundRow, TransactionRow } from "./shared";
export function Overview() {
  const { state } = useFinance();
  const t = totals(state);
  const dialogs = useFinanceDialogs();
  const unverified = state.accounts.filter((a) => !a.verified);
  const remaining = state.installments.find((i) => !i.paid);
  const freeWidth = Math.max(0, (t.free / t.operating) * 100);
  const fundWidth = (t.fundsOperating / t.operating) * 100;
  const debtWidth = (t.uncovered / t.operating) * 100;
  return (
    <>
      <PageHeading
        title="Il tuo denaro, oggi."
        subtitle="Tutto al suo posto. Sai cosa puoi usare e cosa hai già destinato."
        onAdd={() => dialogs.openMovement()}
      />
      <section className="summary-grid" aria-label="Situazione finanziaria">
        <div className="free-summary">
          <div className="summary-top">
            <div>
              <div className="free-label">
                Libero per le spese
                <CircleHelp
                  size={13}
                  aria-label="Capitale operativo meno fondi operativi e rate non coperte"
                />
              </div>
              <div className="free-amount amount" data-testid="free-amount">
                {euro(t.free, 2)}
              </div>
              <p className="free-caption">
                Al netto dei fondi e delle rate. La riserva resta da parte.
              </p>
            </div>
            <div className="summary-icon">
              <ArrowUpRight size={23} strokeWidth={1.4} />
            </div>
          </div>
          <svg
            className="allocation-bar"
            viewBox="0 0 100 7"
            preserveAspectRatio="none"
            aria-label="Ripartizione del capitale operativo"
            role="img"
          >
            <rect x="0" width={Math.max(0, freeWidth - 1)} height="7" rx="1" fill="var(--lime)" />
            <rect
              x={freeWidth}
              width={Math.max(0, fundWidth - 1)}
              height="7"
              rx="1"
              fill="var(--hero-muted)"
            />
            <rect
              x={freeWidth + fundWidth}
              width={debtWidth}
              height="7"
              rx="1"
              fill="var(--hero-foreground)"
            />
          </svg>
          <div className="summary-breakdown">
            <div>
              <span>
                <i className="legend-dot bar-free" />
                Libero
              </span>
              <strong>{euro(t.free)}</strong>
            </div>
            <div>
              <span>
                <i className="legend-dot bar-funds" />
                Nei fondi operativi
              </span>
              <strong>{euro(t.fundsOperating)}</strong>
            </div>
            <div>
              <span>
                <i className="legend-dot bar-debt" />
                Rate da coprire
              </span>
              <strong>{euro(t.uncovered)}</strong>
            </div>
          </div>
        </div>
        <div className="wealth-summary">
          <div className="eyebrow">
            Patrimonio netto
            <ShieldCheck size={13} />
          </div>
          <div className="wealth-amount amount" data-testid="net-worth">
            {euro(t.netWorth, 2)}
          </div>
          <div className="metric-row">
            <span>Conti operativi</span>
            <strong>{euro(t.operating, 2)}</strong>
          </div>
          <div className="metric-row">
            <span>Capitale in riserva</span>
            <strong>{euro(t.reserve, 2)}</strong>
          </div>
          <div className="metric-row total">
            <span>Debito residuo</span>
            <strong>−{euro(t.debt, 2)}</strong>
          </div>
        </div>
      </section>
      <div className="accessibility-strip">
        <span>
          <Wallet size={13} className="text-success" />
          Accessibili subito <strong>{euro(t.immediate)}</strong>
        </span>
        <span>
          <Clock3 size={13} />
          Con attesa o vincoli <strong>{euro(t.assets - t.immediate)}</strong>
        </span>
        <span className="strip-caption">
          Accessibilità del denaro, non disponibilità per nuove spese.
        </span>
      </div>
      <SectionHeading title="I tuoi conti" count="Operativi" to="/conti" link="Tutti i conti" />
      <div className="accounts-grid">
        {state.accounts
          .filter((a) => a.role === "operativo")
          .map((a) => (
            <AccountCard account={a} onClick={() => dialogs.openAccount(a.id)} key={a.id} />
          ))}
      </div>
      <div className="lower-grid">
        <section>
          <SectionHeading
            title="Denaro già destinato"
            count={euro(t.fundsOperating + t.fundsReserve)}
            to="/fondi"
            link="Tutti i fondi"
          />
          <div className="funds-list">
            {state.funds.slice(0, 3).map((f) => (
              <FundRow fund={f} onClick={() => dialogs.openFund(f.id)} key={f.id} />
            ))}
          </div>
          <div className="text-[10px] text-muted-foreground mt-3 flex gap-1.5 items-center">
            <ShieldCheck size={12} />
            {euro(t.fundsReserve)} dei fondi sono coperti dalla riserva.
          </div>
        </section>
        <section>
          <SectionHeading title="In arrivo" onClick={dialogs.openInstallments} link="Piano rate" />
          <div className="due-list">
            <DueRow
              day="27"
              month="NOV"
              name="Bolletta gas"
              account="MPS"
              amount={39}
              tag="Fondo gas"
              covered
              onClick={() =>
                dialogs.openMovement({
                  fundId: "gas",
                  accountId: "mps",
                  initialAmount: "39",
                  initialDescription: "Bolletta gas",
                })
              }
            />
            {remaining && (
              <DueRow
                day={remaining.date.slice(8)}
                month={remaining.date.includes("2027") ? "GEN" : "DIC"}
                name={`Klarna · rata ${state.installments.indexOf(remaining) + 1} di 3`}
                account="N26"
                amount={100}
                tag="Già nel debito"
                onClick={dialogs.openInstallments}
              />
            )}
            <DueRow
              day="05"
              month="DIC"
              name="Streaming"
              account="N26"
              amount={12.99}
              tag="Previsione extra"
              onClick={() =>
                dialogs.openMovement({
                  accountId: "n26",
                  initialAmount: "12,99",
                  initialDescription: "Streaming",
                })
              }
            />
          </div>
          <p className="text-[9px] text-muted-foreground mt-3 leading-relaxed">
            Streaming non è ancora coperto né sottratto dal libero. Le scadenze non sono movimenti.
          </p>
        </section>
      </div>
      {unverified.length > 0 && (
        <div className="verify-banner">
          <CircleHelp size={18} />
          <p>
            {unverified.length === 1
              ? `${unverified[0]?.name}: saldo da verificare.`
              : `${unverified.length} conti hanno un saldo da verificare.`}
            <span>L’ultimo saldo registrato potrebbe non coincidere con quello reale.</span>
          </p>
          <Button asChild variant="subtle">
            <Link to="/verifica" search={{ conto: unverified[0]?.id ?? "mps" }}>
              Verifica
              <ArrowRight size={12} />
            </Link>
          </Button>
        </div>
      )}
      <SectionHeading title="Ultimi movimenti" to="/movimenti" link="Tutti i movimenti" />
      <div className="transaction-list">
        {state.transactions.slice(0, 3).map((tr) => (
          <TransactionRow transaction={tr} key={tr.id} />
        ))}
      </div>
      {dialogs.modals}
    </>
  );
}
function DueRow({
  day,
  month,
  name,
  account,
  amount,
  tag,
  covered = false,
  onClick,
}: {
  day: string;
  month: string;
  name: string;
  account: string;
  amount: number;
  tag: string;
  covered?: boolean;
  onClick: () => void;
}) {
  return (
    <div className="due-row">
      <div className="date-square">
        <b>{day}</b>
        <span>{month}</span>
      </div>
      <div className="due-info">
        <strong>{name}</strong>
        <p>
          <span className={`account-dot account-${account.toLowerCase()}`} />
          {account}
        </p>
      </div>
      <div className="due-amount">
        <strong className="amount">{euro(amount, amount % 1 ? 2 : 0)}</strong>
        <span className={`small-tag ${covered ? "covered" : ""}`}>
          {covered && <CheckCheck size={9} />}
          {tag}
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6"
        aria-label={`Apri ${name}`}
        title={`Apri ${name}`}
        onClick={onClick}
      >
        <ArrowRight size={12} />
      </Button>
    </div>
  );
}
