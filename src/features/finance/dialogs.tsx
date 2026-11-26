import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  Clock3,
  Plus,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFinance } from "./context";
import {
  addMovement,
  allocate,
  DEMO_DATE,
  euro,
  fundBalance,
  payInstallment,
  shortDate,
  totals,
  type Account,
  type Fund,
  type MovementInput,
} from "./model";
import { AccountMark, Empty, TransactionRow } from "./shared";
export function MovementDialog({
  open,
  onClose,
  accountId = "mps",
  fundId = "",
  kind = "uscita",
  initialAmount = "",
  initialDescription = "",
}: {
  open: boolean;
  onClose: () => void;
  accountId?: string;
  fundId?: string;
  kind?: MovementInput["kind"];
  initialAmount?: string;
  initialDescription?: string;
}) {
  const { state, update } = useFinance();
  const [mode, setMode] = useState(kind);
  const [account, setAccount] = useState(accountId);
  const [destination, setDestination] = useState("n26");
  const [fund, setFund] = useState(fundId);
  const [amount, setAmount] = useState(initialAmount);
  const [description, setDescription] = useState(initialDescription);
  const [date, setDate] = useState(DEMO_DATE);
  const [category, setCategory] = useState("Altro");
  const [error, setError] = useState("");
  const selectedAccount = state.accounts.find((a) => a.id === account);
  const value = Number(amount.replace(",", "."));
  const balance = fund ? fundBalance(state, fund) : 0;
  const insufficient = mode === "uscita" && fund && value > balance;
  const effect =
    selectedAccount?.role === "riserva" || mode === "trasferimento" || (mode === "uscita" && fund)
      ? 0
      : mode === "entrata"
        ? value
        : -value;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const next = addMovement(state, {
        kind: mode,
        accountId: account,
        destinationId: destination,
        fundId: fund,
        amount: value,
        description,
        date,
        category,
      });
      if (
        update(
          () => next,
          mode === "trasferimento" ? "Trasferimento registrato" : "Movimento registrato",
        )
      )
        onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Controlla i dati.");
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuovo movimento</DialogTitle>
          <DialogDescription>Registra un movimento già avvenuto.</DialogDescription>
        </DialogHeader>
        <form className="dialog-form" onSubmit={submit}>
          <div className="segmented">
            {(
              [
                { kind: "uscita", label: "Spesa", icon: ArrowUpRight },
                { kind: "entrata", label: "Entrata", icon: ArrowDownLeft },
                { kind: "trasferimento", label: "Trasferimento", icon: ArrowLeftRight },
              ] as const
            ).map((item) => (
              <Button
                type="button"
                variant="ghost"
                className="segment"
                data-active={mode === item.kind}
                onClick={() => {
                  setMode(item.kind);
                  setError("");
                  setFund("");
                }}
                key={item.kind}
              >
                <item.icon size={13} />
                {item.label}
              </Button>
            ))}
          </div>
          <div className="field">
            <label htmlFor="movement-amount">Importo (€)</label>
            <input
              id="movement-amount"
              inputMode="decimal"
              className="form-input amount-input"
              placeholder="0,00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError("");
              }}
              required
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="movement-description">Descrizione</label>
            <input
              id="movement-description"
              className="form-input"
              placeholder={mode === "trasferimento" ? "Giroconto" : "Es. bolletta del gas"}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>
          <div className="form-two">
            <div className="field">
              <label htmlFor="movement-account">
                {mode === "trasferimento" ? "Da conto" : "Conto"}
              </label>
              <select
                id="movement-account"
                className="form-select"
                value={account}
                onChange={(e) => {
                  setAccount(e.target.value);
                  setFund("");
                  setError("");
                }}
              >
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {euro(a.balance)}
                  </option>
                ))}
              </select>
            </div>
            {mode === "trasferimento" ? (
              <div className="field">
                <label htmlFor="movement-destination">A conto</label>
                <select
                  id="movement-destination"
                  className="form-select"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                >
                  {state.accounts
                    .filter((a) => a.id !== account)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div className="field">
                <label htmlFor="movement-date">Data</label>
                <input
                  id="movement-date"
                  type="date"
                  className="form-input"
                  value={date}
                  max={DEMO_DATE}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
            )}
          </div>
          {mode === "uscita" && (
            <div className="field">
              <label htmlFor="movement-fund">Usa un fondo</label>
              <select
                id="movement-fund"
                className="form-select"
                value={fund}
                onChange={(e) => {
                  setFund(e.target.value);
                  setError("");
                }}
              >
                <option value="">Senza fondo · dal denaro libero</option>
                {state.funds
                  .filter((f) => f.role === selectedAccount?.role)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} · {euro(fundBalance(state, f.id))} disponibili
                    </option>
                  ))}
              </select>
            </div>
          )}
          {mode !== "trasferimento" && (
            <div className="field">
              <label htmlFor="movement-category">Categoria</label>
              <select
                id="movement-category"
                className="form-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {["Altro", "Alimentari", "Utenze", "Ristorazione", "Trasporti", "Lavoro"].map(
                  (c) => (
                    <option key={c}>{c}</option>
                  ),
                )}
              </select>
            </div>
          )}
          {selectedAccount?.access !== "immediata" && mode !== "entrata" && (
            <p className="form-help">
              <Clock3 size={12} className="inline mr-1" />
              Conto {selectedAccount?.access}: registra solo un movimento effettivamente concluso,
              non una richiesta di svincolo.
            </p>
          )}
          {insufficient ? (
            <div className="form-error" role="alert">
              Fondo insufficiente: mancano {euro(value - balance, 2)}. Riduci l’importo o scegli
              «Senza fondo».
            </div>
          ) : (
            value > 0 && (
              <div className="consequence">
                <strong>
                  {mode === "trasferimento"
                    ? "Il denaro cambia conto, non il patrimonio."
                    : fund
                      ? "Questa spesa è già coperta dal fondo."
                      : mode === "entrata"
                        ? "Il saldo del conto aumenta."
                        : "La spesa viene sottratta dal conto."}
                </strong>
                {mode === "uscita" && fund ? (
                  <>
                    Conto −{euro(value, 2)} · Fondo −{euro(value, 2)}
                    <br />
                  </>
                ) : null}
                Libero per le spese: {euro(totals(state).free, 2)} →{" "}
                {euro(totals(state).free + effect, 2)}
                {mode === "trasferimento" && (
                  <>
                    <br />
                    Patrimonio invariato. Solo trasferimenti conclusi nello stesso perimetro.
                  </>
                )}
              </div>
            )
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <Button className="action-full" type="submit" disabled={!!insufficient}>
            <Check size={16} />
            {mode === "trasferimento" ? "Registra trasferimento" : "Registra movimento"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function FundDialog({ fund, onClose }: { fund: Fund | null; onClose: () => void }) {
  const { state, update } = useFinance();
  const [mode, setMode] = useState<"alloca" | "libera">("alloca");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  if (!fund) return null;
  const balance = fundBalance(state, fund.id);
  const value = Number(amount.replace(",", "."));
  const signed = mode === "alloca" ? value : -value;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!Number.isFinite(value) || value <= 0)
        throw new Error("Inserisci un importo maggiore di zero.");
      const next = allocate(state, fund.id, signed);
      if (
        update(() => next, mode === "alloca" ? "Denaro destinato al fondo" : "Allocazione liberata")
      )
        onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Importo non valido.");
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{fund.name}</DialogTitle>
          <DialogDescription>
            {euro(balance)} destinati · Copertura{" "}
            {fund.role === "operativo" ? "operativa" : "in riserva"}
          </DialogDescription>
        </DialogHeader>
        <form className="dialog-form" onSubmit={submit}>
          <div className="segmented">
            <Button
              type="button"
              variant="ghost"
              className="segment"
              data-active={mode === "alloca"}
              onClick={() => {
                setMode("alloca");
                setError("");
              }}
            >
              <Plus />
              Destina denaro
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="segment"
              data-active={mode === "libera"}
              onClick={() => {
                setMode("libera");
                setError("");
              }}
            >
              <ArrowUpRight />
              Libera denaro
            </Button>
          </div>
          <div className="field">
            <label htmlFor="fund-amount">Importo (€)</label>
            <input
              id="fund-amount"
              inputMode="decimal"
              className="form-input amount-input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0,00"
              required
            />
          </div>
          <div className="consequence">
            <strong>Nessun denaro viene spostato tra conti.</strong>Il patrimonio rimane{" "}
            {euro(totals(state).netWorth)}.
            {value > 0 && (
              <>
                <br />
                Saldo fondo: {euro(balance)} → {euro(balance + signed)}
                <br />
                {fund.role === "operativo"
                  ? `Libero per le spese: ${euro(totals(state).free)} → ${euro(totals(state).free - signed)}`
                  : "Il capitale resta in riserva; il libero per le spese non cambia."}
              </>
            )}
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" className="action-full">
            <Check />
            {mode === "alloca" ? "Conferma allocazione" : "Conferma rilascio"}
          </Button>
        </form>
        <div>
          <h3 className="text-xs font-semibold mb-3">Storico del fondo</h3>
          {state.entries
            .filter((e) => e.fundId === fund.id)
            .slice(-4)
            .reverse()
            .map((e) => (
              <div key={e.id} className="metric-row">
                <span>
                  {e.kind === "allocazione"
                    ? "Denaro destinato"
                    : e.kind === "utilizzo"
                      ? "Spesa coperta"
                      : "Denaro liberato"}{" "}
                  · {shortDate(e.date)}
                </span>
                <strong>
                  {e.amount > 0 ? "+" : "−"}
                  {euro(Math.abs(e.amount), 2)}
                </strong>
              </div>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function AccountDialog({
  account,
  onClose,
  onMovement,
}: {
  account: Account | null;
  onClose: () => void;
  onMovement: (id: string, kind: MovementInput["kind"]) => void;
}) {
  const { state, update } = useFinance();
  const [edit, setEdit] = useState(false);
  const [access, setAccess] = useState(account?.access ?? "immediata");
  const [role, setRole] = useState(account?.role ?? "operativo");
  const [error, setError] = useState("");
  if (!account) return null;
  const transactions = state.transactions.filter(
    (t) => t.accountId === account.id || t.destinationId === account.id,
  );
  const save = () => {
    const next = {
      ...state,
      accounts: state.accounts.map((a) => (a.id === account.id ? { ...a, access, role } : a)),
    };
    const t = totals(next);
    if (t.operating < t.fundsOperating + t.uncovered || t.reserve < t.fundsReserve) {
      setError(
        "Questo cambio di ruolo lascerebbe fondi o rate senza copertura. Rivedi prima gli impegni.",
      );
      return;
    }
    update(() => next, "Configurazione del conto aggiornata");
    setEdit(false);
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <AccountMark account={account} />
            {account.name}
          </DialogTitle>
          <DialogDescription>
            {account.verified
              ? `Saldo verificato il ${shortDate(account.verified)}`
              : "Saldo registrato, non ancora verificato"}
          </DialogDescription>
        </DialogHeader>
        <div className="amount text-4xl font-semibold">{euro(account.balance, 2)}</div>
        <div className="account-detail-meta">
          <span className="small-tag">
            {account.role === "operativo" ? "Capitale operativo" : "Capitale in riserva"}
          </span>
          <span className="small-tag">Accessibilità {account.access}</span>
        </div>
        {edit ? (
          <div className="dialog-form">
            <div className="form-two">
              <div className="field">
                <label htmlFor="account-role">Ruolo del capitale</label>
                <select
                  id="account-role"
                  className="form-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value as Account["role"])}
                >
                  <option value="operativo">Operativo</option>
                  <option value="riserva">Riserva</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="account-access">Accessibilità</label>
                <select
                  id="account-access"
                  className="form-select"
                  value={access}
                  onChange={(e) => setAccess(e.target.value as Account["access"])}
                >
                  <option value="immediata">Immediata</option>
                  <option value="differita">Differita</option>
                  <option value="vincolata">Vincolata</option>
                </select>
              </div>
            </div>
            <p className="form-help">
              Configurazione dimostrativa, non condizioni verificate del prodotto bancario. Il ruolo
              cambia il perimetro di budget, non il saldo.
            </p>
            {error && <div className="form-error">{error}</div>}
            <Button onClick={save}>Salva configurazione</Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onMovement(account.id, "uscita")}>
              <Plus />
              Movimento
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onMovement(account.id, "trasferimento")}
            >
              <ArrowLeftRight />
              Trasferisci
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEdit(true)}>
              Configura
            </Button>
          </div>
        )}
        <div>
          <div className="section-heading">
            <h2>Movimenti del conto</h2>
            <Button variant="subtle" asChild>
              <Link to="/verifica" search={{ conto: account.id }} onClick={onClose}>
                <CheckCheck size={13} />
                Verifica saldo
              </Link>
            </Button>
          </div>
          {transactions.length ? (
            transactions.slice(0, 5).map((t) => <TransactionRow key={t.id} transaction={t} />)
          ) : (
            <Empty message="Questo conto non ha ancora movimenti registrati." />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function InstallmentDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, update } = useFinance();
  const [confirm, setConfirm] = useState<string | null>(null);
  const debt = totals(state).debt;
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Piano Klarna</DialogTitle>
          <DialogDescription>
            Acquisto da 300 € · 3 rate da 100 € · Addebito su N26
          </DialogDescription>
        </DialogHeader>
        <div className="installment-total">
          <span className="eyebrow">Debito ancora da saldare</span>
          <div className="amount">{euro(debt)}</div>
          <span className="small-tag warning">
            {euro(totals(state).uncovered)} non coperti da fondi
          </span>
        </div>
        <div>
          {state.installments.map((i, index) => (
            <div className="installment-row" key={i.id}>
              <div>
                <p className={i.paid ? "text-muted-foreground" : ""}>
                  Rata {index + 1} · {euro(i.amount)}
                </p>
                <small>
                  {shortDate(i.date)} {i.paid ? "· Pagata" : "· Da pagare"}
                </small>
              </div>
              {i.paid ? (
                <CheckCheck size={19} className="text-success" />
              ) : (
                <Button variant="outline" size="sm" onClick={() => setConfirm(i.id)}>
                  Registra pagamento
                </Button>
              )}
            </div>
          ))}
        </div>
        {confirm ? (
          <div className="dialog-form">
            <div className="consequence">
              <strong>Confermi che la rata è stata pagata?</strong>N26 −100 € · Debito −100 €.
              <br />
              Il libero per le spese e il patrimonio netto non cambiano.
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setConfirm(null)}>
                Annulla
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  if (update((s) => payInstallment(s, confirm), "Pagamento rata registrato"))
                    setConfirm(null);
                }}
              >
                <Check />
                Conferma pagamento
              </Button>
            </div>
          </div>
        ) : (
          <p className="form-help">
            Le rate residue sono già sottratte dal libero per le spese. La scadenza non genera
            automaticamente un movimento.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
