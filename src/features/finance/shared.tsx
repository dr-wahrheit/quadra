import { Link } from "@tanstack/react-router";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowLeftRight,
  BookOpen,
  Car,
  CheckCheck,
  CircleHelp,
  Coffee,
  Flame,
  Landmark,
  Palmtree,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Train,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useFinance } from "./context";
import { euro, fundBalance, shortDate, type Account, type Fund, type Transaction } from "./model";
export const fundIcons: Record<string, LucideIcon> = {
  palmtree: Palmtree,
  car: Car,
  flame: Flame,
  book: BookOpen,
  train: Train,
  shield: ShieldCheck,
};
export function Brand({ mobile = false }: { mobile?: boolean }) {
  return (
    <div className={`brand ${mobile ? "mobile-brand" : ""}`}>
      <span className="brand-symbol" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      saldo<span className="sr-only"> · La tua tesoreria personale</span>
    </div>
  );
}
export function PageHeading({
  title,
  subtitle,
  onAdd,
  action = "Nuovo movimento",
  children,
}: {
  title: string;
  subtitle: string;
  onAdd?: () => void;
  action?: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {onAdd && (
        <Button className="primary-action" onClick={onAdd} aria-label={action} title={action}>
          <Plus size={16} />
          <span>{action}</span>
        </Button>
      )}
      {children}
    </header>
  );
}
export function SectionHeading({
  title,
  count,
  to,
  link = "Vedi tutti",
  onClick,
}: {
  title: string;
  count?: string;
  to?: "/" | "/conti" | "/fondi" | "/movimenti" | "/verifica";
  link?: string;
  onClick?: () => void;
}) {
  return (
    <div className="section-heading">
      <h2>
        {title}
        {count && <small>{count}</small>}
      </h2>
      {to ? (
        <Button variant="subtle" asChild>
          <Link to={to}>
            {link}
            <ArrowRight size={13} />
          </Link>
        </Button>
      ) : onClick ? (
        <Button variant="subtle" onClick={onClick}>
          {link}
          <ArrowRight size={13} />
        </Button>
      ) : null}
    </div>
  );
}
export function AccountMark({ account }: { account: Account }) {
  return (
    <span className={`account-mark account-${account.color}`} aria-hidden="true">
      {account.short}
    </span>
  );
}
export function AccountName({ account }: { account: Account }) {
  return (
    <span className={`inline-flex items-center gap-1.5 account-${account.color}`}>
      <span className="account-dot" />
      {account.name}
    </span>
  );
}
export function AccountCard({ account, onClick }: { account: Account; onClick: () => void }) {
  return (
    <article className={`account-card account-${account.color}`}>
      <div className="account-card-heading">
        <div className="account-identity">
          <AccountMark account={account} />
          <h3 className="account-name">{account.name}</h3>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={onClick}
          aria-label={`Apri conto ${account.name}`}
          title={`Apri ${account.name}`}
        >
          <ArrowUpRight size={14} />
        </Button>
      </div>
      <div className="account-balance amount">{euro(account.balance, 2)}</div>
      <div className="account-meta">
        {account.access === "immediata" ? <Wallet size={11} /> : <Landmark size={11} />}
        {account.role === "operativo" ? "Operativo" : "Riserva"}
        <span>·</span>
        {account.access === "immediata"
          ? "Immediato"
          : account.access === "differita"
            ? "Differito"
            : "Vincolato"}
      </div>
      <div className={`account-status ${!account.verified ? "status-warning" : ""}`}>
        {account.verified ? (
          <>
            <CheckCheck size={11} />
            Verificato il {shortDate(account.verified)}
          </>
        ) : (
          <>
            <CircleHelp size={11} />
            Saldo da verificare
          </>
        )}
      </div>
    </article>
  );
}
export function FundProgress({ fund, balance }: { fund: Fund; balance: number }) {
  return (
    <svg
      className="fund-progress"
      viewBox="0 0 100 4"
      preserveAspectRatio="none"
      role="img"
      aria-label={`${fund.name}: ${euro(balance)} su ${euro(fund.target)}`}
    >
      <rect width="100" height="4" fill="var(--secondary)" />
      <rect
        width={Math.min(100, Math.max(0, (balance / fund.target) * 100))}
        height="4"
        fill="var(--fund-color)"
      />
    </svg>
  );
}
export function FundRow({ fund, onClick }: { fund: Fund; onClick: () => void }) {
  const { state } = useFinance();
  const balance = fundBalance(state, fund.id);
  const Icon = fundIcons[fund.icon] ?? Wallet;
  return (
    <div className={`fund-row fund-${fund.id}`}>
      <span className="fund-icon">
        <Icon size={18} />
      </span>
      <div className="fund-main">
        <div className="fund-top">
          <strong>{fund.name}</strong>
          <span>
            <b>{euro(balance)}</b> / {euro(fund.target)}
          </span>
        </div>
        <FundProgress fund={fund} balance={balance} />
        <div className="fund-foot">
          <span>
            {fund.role === "operativo" ? "Coperto dagli operativi" : "Coperto dalla riserva"}
          </span>
          <span>{euro(fund.contribution)} / mese</span>
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={onClick}
        aria-label={`Gestisci fondo ${fund.name}`}
        title={`Gestisci ${fund.name}`}
      >
        <ArrowRight size={13} />
      </Button>
    </div>
  );
}
export function TransactionRow({ transaction }: { transaction: Transaction }) {
  const { state } = useFinance();
  const account = state.accounts.find((a) => a.id === transaction.accountId);
  const destination = state.accounts.find((a) => a.id === transaction.destinationId);
  const fund = state.funds.find((f) => f.id === transaction.fundId);
  const Icon =
    transaction.kind === "trasferimento"
      ? ArrowLeftRight
      : transaction.kind === "entrata"
        ? ArrowDownLeft
        : transaction.category === "Ristorazione"
          ? Coffee
          : transaction.category === "Utenze"
            ? Flame
            : transaction.category === "Rate"
              ? ShoppingBag
              : transaction.kind === "rettifica"
                ? CheckCheck
                : ArrowUpRight;
  const isPositive =
    transaction.kind === "entrata" || (transaction.kind === "rettifica" && transaction.amount > 0);
  return (
    <div className="transaction-row">
      <div className={`transaction-icon ${isPositive ? "text-success" : ""}`}>
        <Icon size={15} />
      </div>
      <div className="transaction-info">
        <strong>{transaction.description}</strong>
        <p>
          {account && <AccountName account={account} />}
          {destination && (
            <>
              <ArrowRight size={10} />
              <AccountName account={destination} />
            </>
          )}
          <span>· {shortDate(transaction.date)}</span>
          {fund && <span>· Fondo {fund.name}</span>}
        </p>
      </div>
      <span className={`transaction-amount amount ${isPositive ? "text-success" : ""}`}>
        {transaction.kind === "trasferimento" ? "" : isPositive ? "+" : "−"}
        {euro(Math.abs(transaction.amount), 2)}
      </span>
      <div className="transaction-state">
        <span className={`small-tag ${transaction.status === "reconciled" ? "covered" : ""}`}>
          {transaction.status === "reconciled" ? (
            <>
              <CheckCheck size={10} />
              Verificato
            </>
          ) : transaction.status === "pending" ? (
            "In attesa"
          ) : (
            "Registrato"
          )}
        </span>
      </div>
    </div>
  );
}
export function Empty({
  title = "Nessun movimento",
  message = "Non ci sono movimenti in questo elenco.",
  onAdd,
}: {
  title?: string;
  message?: string;
  onAdd?: () => void;
}) {
  return (
    <div className="empty-state">
      <Wallet size={29} strokeWidth={1.3} />
      <h3>{title}</h3>
      <p>{message}</p>
      {onAdd && (
        <Button variant="outline" className="mt-5" onClick={onAdd}>
          <Plus />
          Aggiungi un movimento
        </Button>
      )}
    </div>
  );
}
export function Help({ label }: { label: string }) {
  return (
    <span title={label}>
      <CircleHelp size={13} aria-label={label} />
    </span>
  );
}
