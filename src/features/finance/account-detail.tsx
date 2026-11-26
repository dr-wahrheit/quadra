import { Link } from "@tanstack/react-router";
import { ArrowLeft, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFinance } from "./context";
import { useFinanceDialogs } from "./controller";
import { euro, shortDate } from "./model";
import { AccountMark, Empty, ReserveTransferList, TransactionRow } from "./shared";
export type AccountSearch = {
  q: string;
  kind: string;
  status: string;
  period: string;
  shown: number;
};
export function AccountDetail({
  accountId,
  search,
  onSearch,
}: {
  accountId: string;
  search: AccountSearch;
  onSearch: (search: AccountSearch) => void;
}) {
  const { state } = useFinance();
  const dialogs = useFinanceDialogs();
  const account = state.accounts.find((a) => a.id === accountId);
  const change = (patch: Partial<AccountSearch>) => onSearch({ ...search, ...patch, shown: 25 });
  if (!account)
    return (
      <>
        <Button asChild variant="ghost">
          <Link to="/conti">
            <ArrowLeft />
            Tutti i conti
          </Link>
        </Button>
        <Empty title="Conto non trovato" message="Scegli un conto dall’elenco." />
      </>
    );
  const transactions = state.transactions
    .filter(
      (t) =>
        (t.accountId === accountId || t.destinationId === accountId) &&
        (!search.q ||
          `${t.description} ${t.category}`
            .toLocaleLowerCase("it")
            .includes(search.q.toLocaleLowerCase("it"))) &&
        (!search.kind || t.kind === search.kind) &&
        (!search.status || t.status === search.status) &&
        (!search.period || t.date >= search.period),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const visible = transactions.slice(0, search.shown);
  return (
    <>
      <Button asChild variant="ghost" className="mb-5">
        <Link to="/conti">
          <ArrowLeft />
          Tutti i conti
        </Link>
      </Button>
      <section className="account-page-summary">
        <div className="flex items-center gap-3">
          <AccountMark account={account} />
          <h1 className="text-2xl font-semibold">{account.name}</h1>
        </div>
        <strong className="amount text-4xl block my-5">{euro(account.balance, 2)}</strong>
        <div className="flex flex-wrap gap-2 mb-3">
          <span className="small-tag">
            {account.role === "operativo" ? "Conto per le spese" : "Risparmio in riserva"}
          </span>
          <span className="small-tag">Disponibilità {account.access}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          {account.verified
            ? `Ultima riconciliazione: ${shortDate(account.verified)}`
            : "Saldo da verificare"}
        </p>
        <div className="account-page-actions">
          <Button onClick={() => dialogs.openMovement({ accountId })}>Nuovo movimento</Button>
          {account.role === "riserva" ? (
            <Button variant="outline" onClick={() => dialogs.openReserveTransfer(accountId)}>
              Preleva verso le spese
            </Button>
          ) : null}
          <Button
            variant="outline"
            onClick={() => dialogs.openMovement({ accountId, kind: "trasferimento" })}
          >
            Trasferisci
          </Button>
          <Button variant="outline" asChild>
            <Link to="/verifica" search={{ conto: accountId }}>
              Verifica saldo
            </Link>
          </Button>
          <Button variant="ghost" onClick={() => dialogs.editAccount(accountId)}>
            Modifica conto
          </Button>
        </div>
      </section>
      <ReserveTransferList accountId={accountId} />
      <h2 className="text-lg font-semibold mt-8 mb-4">Movimenti del conto</h2>
      <div className="filters account-movement-filters">
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Cerca movimenti del conto"
            placeholder="Descrizione o categoria…"
            value={search.q}
            onChange={(e) => change({ q: e.target.value })}
          />
        </label>
        <select
          className="form-select"
          aria-label="Filtra per tipo"
          value={search.kind}
          onChange={(e) => change({ kind: e.target.value })}
        >
          <option value="">Tutti i tipi</option>
          <option value="uscita">Spese</option>
          <option value="entrata">Entrate</option>
          <option value="trasferimento">Trasferimenti</option>
          <option value="rettifica">Rettifiche</option>
        </select>
        <select
          className="form-select"
          aria-label="Filtra per stato"
          value={search.status}
          onChange={(e) => change({ status: e.target.value })}
        >
          <option value="">Tutti gli stati</option>
          <option value="confirmed">Registrati</option>
          <option value="reconciled">Verificati</option>
          <option value="pending">In attesa</option>
        </select>
        <select
          className="form-select"
          aria-label="Filtra per periodo"
          value={search.period}
          onChange={(e) => change({ period: e.target.value })}
        >
          <option value="">Tutto il periodo</option>
          <option value="2026-11-20">Ultimi 7 giorni</option>
          <option value="2026-10-28">Ultimi 30 giorni</option>
          <option value="2026-11-01">Novembre 2026</option>
        </select>
      </div>
      <p className="text-xs text-muted-foreground mb-4" role="status">
        {visible.length} di {transactions.length} movimenti
      </p>
      {visible.length ? (
        <div className="transaction-list">
          {visible.map((t, i) => (
            <div key={t.id}>
              {(i === 0 || visible[i - 1]?.date !== t.date) && (
                <h3 className="movement-day">{shortDate(t.date)}</h3>
              )}
              <TransactionRow transaction={t} />
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="Nessun movimento"
          message="Prova a cambiare i filtri oppure registra un movimento."
          onAdd={() => dialogs.openMovement({ accountId })}
        />
      )}
      {transactions.length > visible.length && (
        <Button
          className="mt-5"
          variant="outline"
          onClick={() => onSearch({ ...search, shown: search.shown + 25 })}
        >
          Mostra altri 25 movimenti
        </Button>
      )}
      {dialogs.modals}
    </>
  );
}
