import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, CircleHelp, Clock3, ShieldCheck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFinance } from "./context";
import { useFinanceDialogs } from "./controller";
import {
  euro,
  totals,
  recurringOccurrences,
  forecastEnd,
  DEMO_DATE,
  shortDate,
  type Account,
} from "./model";
import {
  AccountName,
  PageHeading,
  SectionHeading,
  FundRow,
  TransactionRow,
  ReserveTransferList,
} from "./shared";
export function Overview() {
  const { state } = useFinance();
  const t = totals(state);
  const dialogs = useFinanceDialogs();
  const unverified = state.accounts.filter((a) => !a.verified);
  const recurring = recurringOccurrences(state);
  const upcoming = [
    ...recurring.map((rule) => ({
      id: `${rule.id}:${rule.occurrenceDate}`,
      date: rule.occurrenceDate,
      name: rule.description,
      accountId: rule.accountId,
      amount: rule.amount,
      tag:
        rule.uncovered > 0 ? `${euro(rule.uncovered, 2)} già accantonati` : "Già nel salvadanaio",
      onClick: () =>
        dialogs.openMovement({
          accountId: rule.accountId,
          fundId: rule.fundId ?? "",
          initialAmount: String(rule.amount).replace(".", ","),
          initialDescription: rule.description,
          recurringId: rule.id,
          occurrenceDate: rule.occurrenceDate,
        }),
    })),
    ...state.installments
      .filter((i) => !i.paid)
      .map((i) => ({
        id: i.id,
        date: i.date,
        name: `Klarna · rata ${state.installments.indexOf(i) + 1} di 3`,
        accountId: "n26",
        amount: i.amount,
        tag: "Già nel debito",
        onClick: dialogs.openInstallments,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const buckets = [
    { label: "Libero", value: t.free, color: "var(--lime)", className: "bar-free" },
    {
      label: "Nei salvadanai",
      value: t.fundsOperating,
      color: "var(--hero-muted)",
      className: "bar-funds",
    },
    {
      label: "Rate residue",
      value: t.uncovered,
      color: "var(--hero-foreground)",
      className: "bar-debt",
    },
    {
      label: "Ricorrenze",
      value: t.recurringUncovered,
      color: "var(--recurring-color)",
      className: "bar-recurring",
    },
  ];
  const base = Math.max(1, ...[t.operating, t.fundsOperating + t.uncovered + t.recurringUncovered]);
  let position = 0;
  return (
    <>
      <PageHeading
        title="Il tuo denaro, oggi."
        subtitle="Già considerati salvadanai, rate e ricorrenze."
        onAdd={() => dialogs.openMovement()}
      />
      <section className="summary-grid" aria-label="Situazione finanziaria">
        <div className="free-summary">
          <div className="summary-top">
            <div>
              <div className="free-label">
                Libero per le spese
                {unverified.length > 0 && (
                  <Link
                    className="budget-trust"
                    to="/verifica"
                    search={{ conto: unverified[0]?.id ?? "mps" }}
                  >
                    {unverified.length}{" "}
                    {unverified.length === 1 ? "saldo da verificare" : "saldi da verificare"}
                  </Link>
                )}
              </div>
              <div className="free-amount amount" data-testid="free-amount">
                {euro(t.free, 2)}
              </div>
              <p className="free-caption">
                Salvadanai, rate e ricorrenze dei prossimi 30 giorni già considerati.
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
            aria-label="Ripartizione del denaro per le spese"
            role="img"
          >
            {buckets.map((bucket) => {
              const x = position;
              const width = (Math.max(0, bucket.value) / base) * 100;
              position += width;
              return (
                <rect
                  key={bucket.label}
                  x={x}
                  width={Math.max(0, width - 0.6)}
                  height="7"
                  rx="1"
                  fill={bucket.color}
                />
              );
            })}
          </svg>
          <div className="summary-breakdown">
            {buckets
              .filter((bucket) => bucket.className !== "bar-free")
              .map((bucket) => (
                <div key={bucket.label}>
                  <span>
                    <i className={`legend-dot ${bucket.className}`} />
                    {bucket.label}
                  </span>
                  <strong>{euro(bucket.value, bucket.value % 1 ? 2 : 0)}</strong>
                </div>
              ))}
          </div>
          <details className="budget-explanation">
            <summary>Come si calcola</summary>
            <p>
              {euro(t.operating, 2)} sui conti per le spese − {euro(t.fundsOperating, 2)} nei
              salvadanai − {euro(t.uncovered, 2)} di rate − {euro(t.recurringUncovered, 2)} di
              ricorrenze non già coperte.
            </p>
            <p>
              I salvadanai sono quote degli stessi soldi, non altri conti. I risparmi tenuti da
              parte restano fuori dal budget.
            </p>
            <p>
              Ricorrenze dal {shortDate(DEMO_DATE)} al {shortDate(forecastEnd())}, inclusi. Le
              previsioni non sono movimenti: registrale solo quando pagate.
            </p>
          </details>
          {t.free < 0 && (
            <p role="status">Gli impegni superano il denaro per le spese di {euro(-t.free, 2)}.</p>
          )}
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
            <span>Conti per le spese</span>
            <strong>{euro(t.operating, 2)}</strong>
          </div>
          <div className="metric-row">
            <span>Risparmi tenuti da parte</span>
            <strong>{euro(t.reserve, 2)}</strong>
          </div>
          <div className="metric-row total">
            <span>Debito residuo</span>
            <strong>−{euro(t.debt, 2)}</strong>
          </div>
          {t.inTransit > 0 && (
            <p className="form-help">
              {euro(t.inTransit, 2)} in viaggio, già inclusi nei risparmi.
            </p>
          )}
        </div>
      </section>
      <div className="accessibility-strip">
        <span>
          <Wallet size={13} className="text-success" />
          Accessibili subito <strong>{euro(t.immediate)}</strong>
        </span>
        <span>
          <Clock3 size={13} />
          Con attesa o in viaggio <strong>{euro(t.assets - t.immediate)}</strong>
        </span>
        <span className="strip-caption">Saldi lordi, prima degli impegni.</span>
      </div>
      <div className="priority-grid">
        <section aria-label="Prossime scadenze">
          <SectionHeading title="In arrivo" onClick={dialogs.openInstallments} link="Piano rate" />
          <div className="due-list">
            {upcoming.slice(0, 3).map((item) => (
              <DueRow
                key={item.id}
                date={item.date}
                name={item.name}
                account={state.accounts.find((a) => a.id === item.accountId)!}
                amount={item.amount}
                tag={item.tag}
                onClick={item.onClick}
              />
            ))}
          </div>
          {upcoming.length > 3 && (
            <details className="more-upcoming">
              <summary>Altre {upcoming.length - 3} scadenze</summary>
              {upcoming.slice(3).map((item) => (
                <DueRow
                  key={item.id}
                  date={item.date}
                  name={item.name}
                  account={state.accounts.find((a) => a.id === item.accountId)!}
                  amount={item.amount}
                  tag={item.tag}
                  onClick={item.onClick}
                />
              ))}
            </details>
          )}
        </section>
        {unverified.length > 0 && (
          <aside className="verify-banner">
            <CircleHelp size={18} />
            <p>
              {unverified.length === 1
                ? `${unverified[0]?.name}: saldo da verificare.`
                : `${unverified.length} conti da verificare.`}
              <span>Il libero si basa sui saldi registrati. Confrontali con i conti reali.</span>
            </p>
            <Button asChild variant="subtle">
              <Link to="/verifica" search={{ conto: unverified[0]?.id ?? "mps" }}>
                Verifica
                <ArrowRight size={12} />
              </Link>
            </Button>
          </aside>
        )}
      </div>
      <ReserveTransferList />
      <div className="lower-grid compact-overview">
        <section>
          <SectionHeading title="Conti per le spese" to="/conti" link="Tutti i conti" />
          <div className="compact-account-list">
            {state.accounts
              .filter((a) => a.role === "operativo")
              .map((a) => (
                <button
                  key={a.id}
                  className="compact-account"
                  onClick={() => dialogs.openAccount(a.id)}
                >
                  <AccountName account={a} />
                  <strong className="amount">{euro(a.balance, 2)}</strong>
                  <ArrowRight size={13} />
                </button>
              ))}
          </div>
        </section>
        <section>
          <SectionHeading
            title="Denaro nei salvadanai"
            count={euro(t.fundsOperating + t.fundsReserve)}
            to="/fondi"
            link="Tutti i salvadanai"
          />
          <div className="funds-list">
            {state.funds.slice(0, 2).map((f) => (
              <FundRow key={f.id} fund={f} onClick={() => dialogs.openFund(f.id)} />
            ))}
          </div>
          <p className="form-help">
            {euro(t.fundsReserve)} dei salvadanai sono già coperti dai risparmi tenuti da parte.
          </p>
        </section>
      </div>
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
  date,
  name,
  account,
  amount,
  tag,
  onClick,
}: {
  date: string;
  name: string;
  account: Account;
  amount: number;
  tag: string;
  onClick: () => void;
}) {
  return (
    <div className="due-row">
      <div className="date-square">
        <b>{date.slice(8)}</b>
        <span>
          {new Intl.DateTimeFormat("it-IT", { month: "short" })
            .format(new Date(`${date}T12:00:00`))
            .toUpperCase()}
        </span>
      </div>
      <div className="due-info">
        <strong>{name}</strong>
        <p>
          <AccountName account={account} />
        </p>
      </div>
      <div className="due-amount">
        <strong className="amount">{euro(amount, amount % 1 ? 2 : 0)}</strong>
        <span className="small-tag covered">{tag}</span>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        aria-label={`Apri ${name}`}
        onClick={onClick}
      >
        <ArrowRight size={14} />
      </Button>
    </div>
  );
}
