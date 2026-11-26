import { useState } from "react";
import { ArrowRight, Check, CheckCheck, CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFinance } from "./context";
import { useFinanceDialogs } from "./controller";
import { DEMO_DATE, euro, reconcile, shortDate } from "./model";
import { AccountName, Empty, PageHeading, TransactionRow } from "./shared";
export function Reconciliation({ initialAccount = "satispay" }: { initialAccount?: string }) {
  const { state, update } = useFinance();
  const dialogs = useFinanceDialogs();
  const [accountId, setAccountId] = useState(initialAccount);
  const [observed, setObserved] = useState("");
  const [step, setStep] = useState<"input" | "compare" | "done">("input");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [showMovements, setShowMovements] = useState(false);
  const account = state.accounts.find((a) => a.id === accountId);
  if (!account) return null;
  const value = Number(observed.replace(",", "."));
  const difference = Math.round((value - account.balance) * 100) / 100;
  const save = () => {
    try {
      if (difference !== 0 && !confirmed)
        throw new Error("Conferma la rettifica prima di procedere.");
      const next = reconcile(state, account.id, value, DEMO_DATE, reason);
      if (
        update(
          () => next,
          difference === 0 ? "Saldo verificato" : "Rettifica e verifica registrate",
        )
      ) {
        setStep("done");
        setError("");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Controlla il saldo.");
    }
  };
  return (
    <>
      <PageHeading
        title="Un saldo, una certezza."
        subtitle="Confronta il saldo registrato con quello che osservi sul conto."
      />
      <div className="verification-layout">
        <section className="verification-form">
          <form
            className="dialog-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!observed.trim() || !Number.isFinite(value)) {
                setError("Inserisci un saldo valido.");
                return;
              }
              setStep("compare");
              setError("");
            }}
          >
            <div className="field">
              <label htmlFor="verify-account">Quale conto vuoi verificare?</label>
              <select
                id="verify-account"
                className="form-select"
                value={accountId}
                onChange={(e) => {
                  setAccountId(e.target.value);
                  setStep("input");
                  setObserved("");
                  setReason("");
                  setConfirmed(false);
                  setError("");
                }}
              >
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.verified ? "" : " · Da verificare"}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="verify-date">Data del confronto</label>
              <input
                id="verify-date"
                className="form-input"
                type="date"
                value={DEMO_DATE}
                readOnly
              />
              <span className="form-help">
                Saldo corrente al 26 novembre 2026, data dello spazio demo.
              </span>
            </div>
            <div className="compare-grid">
              <div>
                <span className="eyebrow">Saldo registrato in Quadra</span>
                <strong className="amount">{euro(account.balance, 2)}</strong>
              </div>
              <div>
                <span className="eyebrow">Ultima verifica</span>
                <strong className="text-sm block mt-3">
                  {account.verified ? shortDate(account.verified) : "Mai verificato"}
                </strong>
              </div>
            </div>
            <div className="field">
              <label htmlFor="verify-observed">Saldo effettivo osservato (€)</label>
              <input
                id="verify-observed"
                className="form-input amount-input"
                inputMode="decimal"
                placeholder="0,00"
                value={observed}
                onChange={(e) => {
                  setObserved(e.target.value);
                  setStep("input");
                  setConfirmed(false);
                  setError("");
                }}
                required
              />
              <span className="form-help">
                Il saldo che leggi sul conto, o il contante che hai contato.
              </span>
            </div>
            {step === "input" && (
              <Button type="submit" className="action-full">
                Confronta il saldo
                <ArrowRight />
              </Button>
            )}
          </form>
          {step === "compare" && (
            <div className="verification-result">
              <div className={`difference ${difference === 0 ? "text-success" : "status-warning"}`}>
                <span className="eyebrow">Differenza rispetto al registrato</span>
                <div className="amount">
                  {difference > 0 ? "+" : ""}
                  {euro(difference, 2)}
                </div>
              </div>
              {difference === 0 ? (
                <>
                  <div className="consequence">
                    <strong>
                      <CheckCheck className="inline mr-1" size={14} />I saldi coincidono.
                    </strong>
                    Viene registrata una verifica. Nessun movimento e nessuna modifica al saldo.
                  </div>
                  <Button className="action-full mt-4" onClick={save}>
                    <Check />
                    Conferma verifica
                  </Button>
                </>
              ) : (
                <div className="dialog-form">
                  <div className="consequence">
                    <strong>Il saldo non è stato modificato.</strong>Controlla prima eventuali
                    movimenti mancanti. Una rettifica sarà visibile nello storico.
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <Button variant="outline" onClick={() => setShowMovements((v) => !v)}>
                      Controlla movimenti
                    </Button>
                    <Button variant="outline" onClick={() => dialogs.openMovement({ accountId })}>
                      Registra un movimento
                    </Button>
                  </div>
                  {showMovements && (
                    <div>
                      {state.transactions
                        .filter((t) => t.accountId === accountId || t.destinationId === accountId)
                        .slice(0, 4)
                        .map((t) => (
                          <TransactionRow key={t.id} transaction={t} />
                        ))}
                    </div>
                  )}
                  <div className="field">
                    <label htmlFor="verify-reason">Motivazione della rettifica</label>
                    <textarea
                      id="verify-reason"
                      className="form-input"
                      placeholder="Es. commissione bancaria non registrata"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      rows={2}
                    />
                  </div>
                  <label className="flex gap-2 items-start text-xs leading-relaxed">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                      className="mt-0.5 accent-primary"
                    />
                    Confermo la rettifica di {euro(difference, 2)} sul conto {account.name}.
                  </label>
                  <Button
                    onClick={save}
                    className="action-full"
                    disabled={!confirmed || !reason.trim()}
                  >
                    <Check />
                    Registra rettifica e verifica
                  </Button>
                </div>
              )}
            </div>
          )}
          {step === "done" && (
            <div className="consequence mt-6">
              <strong>
                <CheckCheck size={16} className="inline mr-1" />
                Saldo verificato.
              </strong>
              {account.name} · {shortDate(DEMO_DATE)} · {euro(account.balance, 2)}
              <br />
              La verifica è registrata nello storico.
            </div>
          )}
          {error && (
            <div className="form-error mt-4" role="alert">
              {error}
            </div>
          )}
        </section>
        <section>
          <div className="section-heading mt-0">
            <h2>Storico delle verifiche</h2>
          </div>
          {state.snapshots.filter((s) => s.accountId === accountId).length ? (
            state.snapshots
              .filter((s) => s.accountId === accountId)
              .map((s) => (
                <div className="snapshot-row" key={s.id}>
                  <div className="flex justify-between gap-2">
                    <strong>
                      <AccountName account={account} />
                    </strong>
                    <span>{shortDate(s.date)}</span>
                  </div>
                  <p>
                    Registrato {euro(s.registered, 2)} · Osservato {euro(s.observed, 2)}
                  </p>
                  <p>
                    {s.registered === s.observed
                      ? "Saldi coincidenti · Nessuna rettifica"
                      : `Rettifica ${euro(s.observed - s.registered, 2)} · ${s.reason}`}
                  </p>
                </div>
              ))
          ) : (
            <Empty
              title="Nessuna nuova verifica"
              message={
                account.verified
                  ? `Ultimo saldo verificato il ${shortDate(account.verified)}. Le nuove verifiche saranno riportate qui.`
                  : "Questo conto non ha ancora un saldo verificato."
              }
            />
          )}
          <div className="verify-banner">
            <CircleHelp size={17} />
            <p>
              Registrato non significa verificato.
              <span>
                Un movimento manuale aggiorna il saldo; una verifica lo confronta con il conto
                reale.
              </span>
            </p>
          </div>
        </section>
      </div>
      {dialogs.modals}
    </>
  );
}
