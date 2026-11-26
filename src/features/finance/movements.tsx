import { Search } from "lucide-react";
import { useState } from "react";
import { useFinance } from "./context";
import { useFinanceDialogs } from "./controller";
import { Empty, PageHeading, TransactionRow } from "./shared";
export function Movements() {
  const { state } = useFinance();
  const dialogs = useFinanceDialogs();
  const [query, setQuery] = useState("");
  const [account, setAccount] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [period, setPeriod] = useState("");
  const transactions = state.transactions
    .filter(
      (t) =>
        (!query ||
          `${t.description} ${t.category}`
            .toLocaleLowerCase("it")
            .includes(query.toLocaleLowerCase("it"))) &&
        (!account || t.accountId === account || t.destinationId === account) &&
        (!type || t.kind === type) &&
        (!status || t.status === status) &&
        (!period || t.date >= period),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <PageHeading
        title="I tuoi movimenti"
        subtitle="Entrate, spese e trasferimenti realmente registrati."
        onAdd={() => dialogs.openMovement()}
      />
      <div className="filters">
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Cerca movimenti"
            placeholder="Cerca descrizione o categoria…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className="form-select"
          aria-label="Filtra per conto"
          value={account}
          onChange={(e) => setAccount(e.target.value)}
        >
          <option value="">Tutti i conti</option>
          {state.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          className="form-select"
          aria-label="Filtra per tipo"
          value={type}
          onChange={(e) => setType(e.target.value)}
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
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Tutti gli stati</option>
          <option value="confirmed">Registrati</option>
          <option value="reconciled">Verificati</option>
          <option value="pending">In attesa</option>
        </select>
        <select
          className="form-select"
          aria-label="Filtra per periodo"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          <option value="">Tutto il periodo</option>
          <option value="2026-11-19">Ultimi 7 giorni</option>
          <option value="2026-11-01">Novembre 2026</option>
        </select>
      </div>
      <div className="text-[11px] text-muted-foreground mb-3">
        {transactions.length} moviment{transactions.length === 1 ? "o" : "i"}
      </div>
      {transactions.length ? (
        <div className="transaction-list">
          {transactions.map((t) => (
            <TransactionRow key={t.id} transaction={t} />
          ))}
        </div>
      ) : (
        <Empty
          title={query ? "Nessun risultato" : "Nessun movimento"}
          message={
            query
              ? "Prova una descrizione diversa o modifica i filtri."
              : "Non ci sono movimenti per i filtri selezionati."
          }
          onAdd={() => dialogs.openMovement({ accountId: account || "mps" })}
        />
      )}
      {dialogs.modals}
    </>
  );
}
