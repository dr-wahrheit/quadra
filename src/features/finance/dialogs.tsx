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
  requestReserveTransfer,
  recurringOccurrences,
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
import { AccountMark, Empty } from "./shared";
export function MovementDialog({
  open,
  onClose,
  accountId = "mps",
  fundId = "",
  kind = "uscita",
  initialAmount = "",
  initialDescription = "",
  recurringId,
  occurrenceDate,
}: {
  open: boolean;
  onClose: () => void;
  accountId?: string;
  fundId?: string;
  kind?: MovementInput["kind"];
  initialAmount?: string;
  initialDescription?: string;
  recurringId?: string;
  occurrenceDate?: string;
}) {
  const { state, update } = useFinance();
  const [mode, setMode] = useState(kind);
  const [occurrenceKey, setOccurrenceKey] = useState(
    recurringId && occurrenceDate ? `${recurringId}:${occurrenceDate}` : "",
  );
  const occurrences = recurringOccurrences(state);
  const selectedOccurrence = occurrences.find(
    (r) => `${r.id}:${r.occurrenceDate}` === occurrenceKey,
  );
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
  const movementInput: MovementInput = {
    kind: mode,
    accountId: account,
    destinationId: destination,
    fundId: fund,
    amount: value,
    description: description || "Anteprima",
    date,
    category,
    recurringId: mode === "uscita" ? selectedOccurrence?.id : undefined,
    occurrenceDate: mode === "uscita" ? selectedOccurrence?.occurrenceDate : undefined,
  };
  let projectedFree: number | null = null;
  let previewError = "";
  if (Number.isFinite(value) && value > 0) {
    try {
      projectedFree = totals(addMovement(state, movementInput, "preview")).free;
    } catch (e) {
      previewError = e instanceof Error ? e.message : "Controlla i dati.";
    }
  }
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const next = addMovement(state, { ...movementInput, description });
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
                  setOccurrenceKey("");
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
                  setOccurrenceKey("");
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
          {mode === "uscita" && occurrences.length > 0 && (
            <div className="field">
              <label htmlFor="movement-occurrence">Scadenza collegata (facoltativa)</label>
              <select
                id="movement-occurrence"
                className="form-select"
                value={occurrenceKey}
                onChange={(e) => {
                  setOccurrenceKey(e.target.value);
                  setError("");
                  const occurrence = occurrences.find(
                    (r) => `${r.id}:${r.occurrenceDate}` === e.target.value,
                  );
                  if (occurrence) {
                    setAccount(occurrence.accountId);
                    setFund(occurrence.fundId ?? "");
                    setAmount(String(occurrence.amount).replace(".", ","));
                    setDescription(occurrence.description);
                  }
                }}
              >
                <option value="">Nessuna · spesa non prevista</option>
                {occurrences.map((r) => (
                  <option key={`${r.id}:${r.occurrenceDate}`} value={`${r.id}:${r.occurrenceDate}`}>
                    {r.description} · {shortDate(r.occurrenceDate)}
                  </option>
                ))}
              </select>
              <p className="form-help">
                Collega una spesa già prevista per sostituire il suo accantonamento con il pagamento
                reale.
              </p>
            </div>
          )}
          {mode === "uscita" && (
            <div className="field">
              <label htmlFor="movement-fund">Usa un salvadanaio</label>
              <select
                id="movement-fund"
                className="form-select"
                value={fund}
                onChange={(e) => {
                  setFund(e.target.value);
                  setError("");
                }}
              >
                <option value="">Senza salvadanaio · dal denaro libero</option>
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
          {selectedOccurrence && mode === "uscita" && (
            <p className="form-help">
              Questa spesa chiude la scadenza prevista del{" "}
              {shortDate(selectedOccurrence.occurrenceDate)}. Il suo accantonamento viene sostituito
              dal pagamento reale, senza doppie sottrazioni.
            </p>
          )}
          {previewError && !insufficient && (
            <div className="form-error" role="alert">
              {previewError}
            </div>
          )}
          {insufficient ? (
            <div className="form-error" role="alert">
              Salvadanaio insufficiente: mancano {euro(value - balance, 2)}. Riduci l’importo o
              scegli «Senza salvadanaio».
            </div>
          ) : (
            value > 0 &&
            projectedFree !== null && (
              <div className="consequence">
                <strong>
                  {mode === "trasferimento"
                    ? "Il denaro cambia conto, non il patrimonio."
                    : fund
                      ? "Questa spesa è già coperta dal salvadanaio."
                      : mode === "entrata"
                        ? "Il saldo del conto aumenta."
                        : "La spesa viene sottratta dal conto."}
                </strong>
                {mode === "uscita" && fund ? (
                  <>
                    Conto −{euro(value, 2)} · Salvadanaio −{euro(value, 2)}
                    <br />
                  </>
                ) : null}
                Libero per le spese: {euro(totals(state).free, 2)} →{" "}
                {euro(projectedFree ?? totals(state).free, 2)}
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
          <Button className="action-full" type="submit" disabled={!!insufficient || !!previewError}>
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
        update(
          () => next,
          mode === "alloca" ? "Denaro destinato al salvadanaio" : "Allocazione liberata",
        )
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
                Saldo salvadanaio: {euro(balance)} → {euro(balance + signed)}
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
          <h3 className="text-xs font-semibold mb-3">Storico del salvadanaio</h3>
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
}: {
  account: Account | null;
  onClose: () => void;
}) {
  const { state, update } = useFinance();
  const [access, setAccess] = useState(account?.access ?? "immediata");
  const [role, setRole] = useState(account?.role ?? "operativo");
  const [error, setError] = useState("");
  if (!account) return null;
  const save = () => {
    if (
      role !== account.role &&
      state.reserveTransfers.some(
        (t) =>
          (t.accountId === account.id || t.destinationId === account.id) &&
          (t.status === "requested" || t.status === "in_transit"),
      )
    ) {
      setError("Completa o annulla il prelievo in corso prima di cambiare il ruolo del conto.");
      return;
    }
    const next = {
      ...state,
      accounts: state.accounts.map((a) => (a.id === account.id ? { ...a, access, role } : a)),
    };
    const t = totals(next);
    if (t.free < 0 || t.reserveFree < 0) {
      setError(
        "Questo cambio di ruolo lascerebbe salvadanai o rate senza copertura. Rivedi prima gli impegni.",
      );
      return;
    }
    update(() => next, "Configurazione del conto aggiornata");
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
        {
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
        }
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
            {euro(totals(state).uncovered)} non coperti da salvadanai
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

export function ReserveTransferDialog({
  accountId,
  onClose,
}: {
  accountId: string;
  onClose: () => void;
}) {
  const { state, update } = useFinance();
  const [source, setSource] = useState(
    accountId || state.accounts.find((a) => a.role === "riserva")?.id || "",
  );
  const [destination, setDestination] = useState(
    state.accounts.find((a) => a.role === "operativo")?.id || "",
  );
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Prelievo dalla riserva</DialogTitle>
          <DialogDescription>
            Annota una richiesta già fatta presso il conto. Quadra non avvia prelievi o bonifici.
          </DialogDescription>
        </DialogHeader>
        <form
          className="dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const next = requestReserveTransfer(state, {
                accountId: source,
                destinationId: destination,
                amount: Number(amount.replace(",", ".")),
                expectedDate: String(new FormData(e.currentTarget).get("expectedDate") ?? ""),
              });
              if (update(() => next, "Richiesta di prelievo annotata")) onClose();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Controlla i dati.");
            }
          }}
        >
          <div className="field">
            <label htmlFor="reserve-source">Dal conto di riserva</label>
            <select
              id="reserve-source"
              className="form-select"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              {state.accounts
                .filter((a) => a.role === "riserva")
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {euro(a.balance, 2)}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="reserve-destination">Al conto per le spese</label>
            <select
              id="reserve-destination"
              className="form-select"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            >
              {state.accounts
                .filter((a) => a.role === "operativo")
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="form-two">
            <div className="field">
              <label htmlFor="reserve-amount">Importo da prelevare (€)</label>
              <input
                id="reserve-amount"
                className="form-input"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="reserve-expected">Arrivo previsto (facoltativo)</label>
              <input
                id="reserve-expected"
                name="expectedDate"
                className="form-input"
                type="date"
                min={DEMO_DATE}
              />
            </div>
          </div>
          <div className="consequence">
            <strong>Non è ancora denaro per le spese.</strong>Il libero resta{" "}
            {euro(totals(state).free, 2)} e il patrimonio non cambia. Sono prelevabili solo risparmi
            non già destinati a salvadanai o altri prelievi. Confermerai separatamente l’uscita dal
            conto e l’arrivo effettivo.
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <Button className="action-full" type="submit">
            Annota richiesta di prelievo
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
