import { PersonalFormDialog } from "./form-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { accountColorStyle } from "./account-color-style";
import { useId, useRef, useState } from "react";
import { CreditCard, Pencil, Plus, Repeat2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  creditCardStatements,
  creditCardBalances,
  liabilityBalances,
  pendingCardPurchases,
  topUpPreview,
  paymentAccountForecast,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
import { euro } from "../finance/model";
import { parseEuroInput, personalToday } from "./client";
type Props = {
  state: PersistentWorkspace;
  send: (op: FinanceCommand["operation"]) => Promise<boolean>;
  disabled: boolean;
  saveError?: string | undefined;
};
const money = (n: number) => euro(n / 100, 2);
const date = (d: string) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const accountName = (s: PersistentWorkspace, id: string) =>
  s.accounts.find((a) => a.id === id)?.name ?? "Conto";

export function CreditCardSummary({ state }: { state: PersistentWorkspace }) {
  if (!state.creditCards.length) return null;
  return (
    <section className="credit-card-summary" aria-label="Riepilogo carte di credito">
      <h3 className="mt-6 mb-3">Le tue carte di credito</h3>
      <p className="form-help mb-3">
        Gli importi da saldare sono già inclusi nel debito residuo e nel libero per le spese.
      </p>
      <div className="accounts-grid">
        {creditCardBalances(state).map(({ card, statements, unpaidCents }) => {
          const account = state.accounts.find((a) => a.id === card.accountId);
          return (
            <article
              className="personal-account"
              key={card.id}
              style={accountColorStyle(account?.color)}
            >
              <div className="account-identity">
                <span className="account-access-icon">
                  <CreditCard size={20} aria-hidden="true" />
                </span>
                <h4>{card.name}</h4>
              </div>
              <p className="form-help mt-3">Da saldare</p>
              <div className="account-balance amount">{money(unpaidCents)}</div>
              <p className="account-meta">
                Addebito su {account?.name ?? "Conto"}
                {card.active ? "" : " · Carta disattivata"}
              </p>
              {statements.length ? (
                <ul className="personal-items">
                  {statements.map((s) => (
                    <li key={s.dueDate}>
                      <span>Addebito {date(s.dueDate)}</span>
                      <strong>{money(s.amountCents)}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="form-help mt-3">Nessun addebito in sospeso.</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function LiabilitySummaryCard({
  state,
  balance,
}: {
  state: PersistentWorkspace;
  balance: ReturnType<typeof liabilityBalances>[number];
}) {
  const [expanded, setExpanded] = useState(false);
  const [shown, setShown] = useState(25);
  const planId = useId();
  const { liability, installments, next, outstandingCents, remainingCount } = balance;
  const account = state.accounts.find(
    (a) => a.id === (next?.accountId ?? installments[0]?.accountId),
  );
  return (
    <article
      className="personal-account"
      aria-label={liability.description}
      style={accountColorStyle(account?.color)}
    >
      <div className="account-identity">
        <span className="account-access-icon">
          <CreditCard size={20} aria-hidden="true" />
        </span>
        <h4>{liability.description}</h4>
      </div>
      <p className="form-help mt-3">{liability.provider}</p>
      <p className="form-help mt-3">Ancora da pagare</p>
      <div className="account-balance amount">{money(outstandingCents)}</div>
      <p>{remainingCount === 1 ? "1 rata residua" : `${remainingCount} rate residue`}</p>
      {next ? (
        <>
          <p className="form-help mt-3">
            Prossima rata: {money(next.amountCents)} il {date(next.dueDate)}
          </p>
          <p className="account-meta">Addebito su {accountName(state, next.accountId)}</p>
          {next.dueDate < personalToday() && (
            <p className="form-help">Questa rata risulta scaduta e ancora da pagare.</p>
          )}
        </>
      ) : (
        <p className="form-help mt-3">Finanziamento saldato.</p>
      )}
      <Button
        className="mt-4"
        variant="outline"
        size="sm"
        aria-expanded={expanded}
        aria-controls={planId}
        onClick={() => {
          setExpanded((value) => !value);
          setShown(25);
        }}
      >
        {expanded ? "Nascondi piano rate" : "Mostra piano rate"}
      </Button>
      {expanded && (
        <div id={planId} role="region" aria-label={`Piano rate ${liability.description}`}>
          <ul className="personal-items">
            {installments.slice(0, shown).map((i) => (
              <li key={i.id} className="payment-row">
                <div className="payment-item-main">
                  <span>
                    {date(i.dueDate)} · {i.paid ? "Pagata" : "Da pagare"}
                  </span>
                  <p className="form-help">
                    {accountName(state, i.accountId)}
                    {i.fundId
                      ? ` · ${state.funds.find((f) => f.id === i.fundId)?.name ?? "Salvadanaio"}`
                      : ""}
                  </p>
                </div>
                <strong>{money(i.amountCents)}</strong>
              </li>
            ))}
          </ul>
          {installments.length > shown && (
            <Button variant="outline" size="sm" onClick={() => setShown((value) => value + 25)}>
              Mostra altre 25 rate
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

export function LiabilitySummary({ state }: { state: PersistentWorkspace }) {
  if (!state.liabilities.some((l) => !l.archived)) return null;
  return (
    <section className="liability-summary" aria-label="Riepilogo finanziamenti">
      <h3 className="mt-6 mb-3">Finanziamenti</h3>
      <p className="form-help mb-3">
        Le rate residue sono già incluse nel debito e negli impegni. Apri il piano per controllare
        tutte le scadenze.
      </p>
      <div className="accounts-grid">
        {liabilityBalances(state).map((balance) => (
          <LiabilitySummaryCard key={balance.liability.id} state={state} balance={balance} />
        ))}
      </div>
    </section>
  );
}

export function PaymentSettings({ state, send, disabled, saveError }: Props) {
  const accounts = state.accounts.filter((a) => !a.archived && a.role === "operativo");
  const [cardEditor, setCardEditor] = useState<string | null>(null);
  const [ruleEditor, setRuleEditor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const cardOpener = useRef<HTMLButtonElement | null>(null);
  const card = state.creditCards.find((c) => c.id === cardEditor);
  const openingDebts = state.cardPurchases.filter(
    (p) => p.cardId === card?.id && p.origin === "opening" && !p.voidedAt,
  );
  const closedDebt = openingDebts.find((p) => (p.openingPeriod ?? "closed") === "closed");
  const currentDebt = openingDebts.find((p) => p.openingPeriod === "current");
  const canEditOpening = !card || state.onboarding === "draft";
  const rule = state.topUpRules.find((r) => r.id === ruleEditor);
  async function submit(
    event: React.FormEvent<HTMLFormElement>,
    op: (data: FormData) => FinanceCommand["operation"],
    close: () => void,
  ) {
    event.preventDefault();
    setError("");
    try {
      const data = new FormData(event.currentTarget);
      for (const period of ["closed", "current"] as const) {
        if (data.has(`opening-${period}`) && String(data.get(`opening-${period}`)).trim()) {
          const amount = parseEuroInput(String(data.get(`opening-${period}`)));
          if (amount < 0) throw new Error("Gli importi iniziali non possono essere negativi.");
          if (amount > 0 && !data.get(`openingDue-${period}`))
            throw new Error(
              `Indica la data di addebito ${period === "closed" ? "dell’estratto già chiuso" : "del periodo in corso"}.`,
            );
        }
      }
      if (await send(op(data))) close();
      else setFailed(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dati non validi");
    }
  }
  return (
    <>
      {error && !cardEditor && !ruleEditor && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <section className="account-page-summary payment-settings">
        <h2>
          <CreditCard size={22} aria-hidden="true" /> Carte di credito
        </h2>
        <p>
          La spesa impegna il denaro subito. Il saldo dell’estratto conto chiude il debito senza
          creare una seconda spesa.
        </p>
        <ul className="personal-items">
          {state.creditCards.map((c) => (
            <li key={c.id}>
              <CreditCard size={20} aria-hidden="true" />
              <div className="payment-item-main">
                <strong>{c.name}</strong>
                <p className="form-help">
                  {accountName(state, c.accountId)} · Chiusura il {c.closingDay}, addebito il{" "}
                  {c.paymentDay} del mese successivo · {c.active ? "Attiva" : "Disattivata"}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Modifica carta ${c.name}`}
                onClick={(event) => {
                  cardOpener.current = event.currentTarget;
                  setError("");
                  setFailed(false);
                  setCardEditor(c.id);
                }}
                disabled={disabled}
              >
                <Pencil size={18} />
              </Button>
            </li>
          ))}
        </ul>
        <Button
          variant="outline"
          disabled={disabled || !accounts.length}
          onClick={(event) => {
            cardOpener.current = event.currentTarget;
            setFailed(false);
            setCardEditor("new");
            setError("");
          }}
        >
          <Plus size={16} /> Aggiungi carta di credito
        </Button>
        <Dialog
          open={Boolean(cardEditor)}
          onOpenChange={(value) => {
            if (!value) setCardEditor(null);
          }}
        >
          <DialogContent
            className="personal-form-dialog"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              cardOpener.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>{card ? `Modifica ${card.name}` : "Nuova carta a saldo"}</DialogTitle>
              <DialogDescription>
                Definisci il conto di addebito e il calendario della carta.
              </DialogDescription>
            </DialogHeader>
            {cardEditor && (
              <form
                key={cardEditor}
                className="dialog-form"
                onSubmit={(e) =>
                  submit(
                    e,
                    (d) => ({
                      type: "saveCreditCard",
                      card: {
                        id: card?.id ?? crypto.randomUUID(),
                        name: String(d.get("name")),
                        accountId: String(d.get("account")),
                        closingDay: Number(d.get("closing")),
                        paymentDay: Number(d.get("payment")),
                        active: d.get("active") === "on",
                      },
                      openingDebt: null,
                      ...(canEditOpening
                        ? {
                            openingDebts: (["closed", "current"] as const).flatMap((period) => {
                              const amount = String(d.get(`opening-${period}`)).trim();
                              const amountCents = amount ? parseEuroInput(amount) : 0;
                              return amountCents > 0
                                ? [
                                    {
                                      id:
                                        (period === "closed" ? closedDebt : currentDebt)?.id ??
                                        crypto.randomUUID(),
                                      amountCents,
                                      dueDate: String(d.get(`openingDue-${period}`)),
                                      period,
                                    },
                                  ]
                                : [];
                            }),
                          }
                        : {}),
                    }),
                    () => setCardEditor(null),
                  )
                }
              >
                <fieldset className="modal-form-fields" disabled={disabled}>
                  <label className="field">
                    Nome carta
                    <input
                      name="name"
                      className="form-input"
                      required
                      maxLength={120}
                      defaultValue={card?.name}
                    />
                  </label>
                  <label className="field">
                    Conto di addebito
                    <select name="account" className="form-select" defaultValue={card?.accountId}>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="form-two">
                    <label className="field">
                      Giorno chiusura estratto conto
                      <input
                        name="closing"
                        className="form-input"
                        type="number"
                        min="1"
                        max="31"
                        required
                        defaultValue={card?.closingDay ?? 31}
                      />
                    </label>
                    <label className="field">
                      Giorno addebito nel mese successivo
                      <input
                        name="payment"
                        className="form-input"
                        type="number"
                        min="1"
                        max="31"
                        required
                        defaultValue={card?.paymentDay ?? 15}
                      />
                    </label>
                  </div>
                  <p className="form-help">
                    La chiusura include gli acquisti di quel giorno. Nei mesi più corti si usa
                    l’ultimo giorno. Le modifiche al calendario valgono per i nuovi acquisti; quelli
                    registrati mantengono le proprie scadenze. Il plafond non entra nel denaro
                    disponibile.
                  </p>
                  {canEditOpening && (
                    <div className="opening-card-periods">
                      <h3>Situazione della carta al {date(state.startDate)}</h3>
                      <p className="form-help">
                        Inserisci separatamente i due periodi già compresi nella situazione
                        iniziale. Entrambi impegnano denaro, ciascuno alla propria scadenza. Lascia
                        vuoto o indica zero se non hai importi da riportare.
                      </p>
                      {closedDebt && !closedDebt.openingPeriod && (
                        <p className="form-help">
                          Il precedente importo unico è riportato nell’estratto già chiuso. Verifica
                          che appartenga a quel periodo e, se serve, separalo dalle spese in corso.
                        </p>
                      )}
                      {(["closed", "current"] as const).map((period) => {
                        const debt = period === "closed" ? closedDebt : currentDebt;
                        return (
                          <div key={period} className="opening-card-period">
                            <h4>
                              {period === "closed"
                                ? "Estratto conto già chiuso e ancora da pagare"
                                : "Spese del periodo in corso già effettuate alla partenza"}
                            </h4>
                            <p className="form-help">
                              {period === "closed"
                                ? "L’importo dell’ultimo estratto conto, già definito e ancora da addebitare sul conto bancario."
                                : `Gli acquisti del periodo aperto già inclusi nella situazione del ${date(state.startDate)}, che saranno addebitati con il prossimo estratto.`}
                            </p>
                            <div className="form-two">
                              <label className="field">
                                {period === "closed"
                                  ? "Importo estratto già chiuso (€)"
                                  : "Importo periodo in corso alla partenza (€)"}
                                <input
                                  name={`opening-${period}`}
                                  defaultValue={debt ? (debt.amountCents / 100).toFixed(2) : ""}
                                  className="form-input"
                                  inputMode="decimal"
                                  placeholder="Facoltativo"
                                />
                              </label>
                              <label className="field">
                                {period === "closed"
                                  ? "Data addebito estratto già chiuso"
                                  : "Data addebito periodo in corso"}
                                <input
                                  name={`openingDue-${period}`}
                                  defaultValue={debt?.dueDate}
                                  className="form-input"
                                  type="date"
                                  min={state.startDate}
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })}
                      <p className="form-help">
                        Non sommare importi con scadenze diverse e non registrarli anche come
                        finanziamenti. Gli acquisti già compresi qui non vanno reinseriti nei
                        Movimenti: registrerai solo quelli successivi, non inclusi nella situazione
                        iniziale.
                      </p>
                    </div>
                  )}
                  <label className="payment-checkbox">
                    <input
                      type="checkbox"
                      name="active"
                      aria-describedby="card-active-help"
                      defaultChecked={card?.active ?? true}
                    />{" "}
                    Usa questa carta per registrare nuove spese
                  </label>
                  <p className="form-help" id="card-active-help">
                    Se disattivata, gli importi ancora da pagare restano conteggiati.
                  </p>
                  {(error || failed) && (
                    <p className="form-error" role="alert">
                      {error ||
                        saveError ||
                        "Salvataggio non riuscito. Chiudi il modulo per verificare eventuali operazioni in sospeso."}
                    </p>
                  )}
                </fieldset>
                <div className="modal-form-actions">
                  <Button disabled={disabled}>Salva carta</Button>
                  <Button type="button" variant="ghost" onClick={() => setCardEditor(null)}>
                    Annulla
                  </Button>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </section>
      <section className="account-page-summary payment-settings">
        <h2>
          <Repeat2 size={22} aria-hidden="true" /> Reintegri periodici
        </h2>
        <p>
          Riporta un conto, per esempio Satispay, al saldo obiettivo. È un trasferimento tra conti:
          le spese restano quelle registrate sul conto di destinazione.
        </p>
        <ul className="personal-items">
          {state.topUpRules.map((r) => (
            <li key={r.id}>
              <Repeat2 size={20} aria-hidden="true" />
              <div className="payment-item-main">
                <strong>{r.name}</strong>
                <p className="form-help">
                  {accountName(state, r.accountId)} → {accountName(state, r.destinationId)} ·
                  Obiettivo {money(r.targetCents)} ·{" "}
                  {r.frequency === "weekly" ? "Settimanale" : "Mensile"} ·{" "}
                  {r.active ? "Attivo" : "Disattivato"}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                disabled={disabled}
                aria-label={`Modifica reintegro ${r.name}`}
                onClick={() => {
                  setRuleEditor(r.id);
                  setError("");
                  setFailed(false);
                }}
              >
                <Pencil size={18} />
              </Button>
            </li>
          ))}
        </ul>
        <Button
          variant="outline"
          disabled={disabled || accounts.length < 2}
          onClick={() => {
            setRuleEditor("new");
            setFailed(false);
            setError("");
          }}
        >
          <Plus size={16} /> Aggiungi reintegro
        </Button>
        {accounts.length < 2 && (
          <p className="form-help">
            Servono due conti per le spese, per esempio banca e Satispay disponibile.
          </p>
        )}
        <PersonalFormDialog
          open={Boolean(ruleEditor)}
          onOpenChange={(open) => {
            if (!open) setRuleEditor(null);
          }}
          title={rule ? `Modifica ${rule.name}` : "Nuovo reintegro"}
          disabled={disabled}
          error={
            error ||
            (failed
              ? saveError ||
                "Salvataggio non riuscito. Chiudi il modulo per verificare la richiesta."
              : undefined)
          }
        >
          {ruleEditor && (
            <form
              key={ruleEditor}
              className="dialog-form payment-config-form"
              onSubmit={(e) =>
                submit(
                  e,
                  (d) => ({
                    type: "saveTopUpRule",
                    rule: {
                      id: rule?.id ?? crypto.randomUUID(),
                      name: String(d.get("name")),
                      accountId: String(d.get("account")),
                      destinationId: String(d.get("destination")),
                      targetCents: parseEuroInput(String(d.get("target"))),
                      minimumCents: parseEuroInput(String(d.get("minimum"))),
                      firstDate: String(d.get("firstDate")),
                      frequency: String(d.get("frequency")) as "weekly" | "monthly",
                      active: d.get("active") === "on",
                    },
                  }),
                  () => setRuleEditor(null),
                )
              }
            >
              <label className="field">
                Nome reintegro
                <input
                  name="name"
                  className="form-input"
                  maxLength={120}
                  required
                  defaultValue={rule?.name ?? "Ricarica Satispay"}
                />
              </label>
              <div className="form-two">
                <label className="field">
                  Conto di origine
                  <select
                    name="account"
                    className="form-select"
                    defaultValue={rule?.accountId ?? accounts[0]?.id}
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Conto da reintegrare
                  <select
                    name="destination"
                    className="form-select"
                    defaultValue={rule?.destinationId ?? accounts[1]?.id}
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="form-two">
                <label className="field">
                  Saldo obiettivo (€)
                  <input
                    name="target"
                    inputMode="decimal"
                    className="form-input"
                    required
                    defaultValue={((rule?.targetCents ?? 20000) / 100).toFixed(2)}
                  />
                </label>
                <label className="field">
                  Soglia minima di ricarica (€)
                  <input
                    name="minimum"
                    inputMode="decimal"
                    className="form-input"
                    required
                    defaultValue={((rule?.minimumCents ?? 500) / 100).toFixed(2)}
                  />
                </label>
              </div>
              <div className="form-two">
                <label className="field">
                  Frequenza reintegro
                  <select
                    name="frequency"
                    className="form-select"
                    defaultValue={rule?.frequency ?? "weekly"}
                  >
                    <option value="weekly">Settimanale</option>
                    <option value="monthly">Mensile</option>
                  </select>
                </label>
                <label className="field">
                  Prima ricarica prevista
                  <input
                    name="firstDate"
                    className="form-input"
                    type="date"
                    min={state.startDate}
                    required
                    defaultValue={rule?.firstDate}
                  />
                </label>
              </div>
              <p className="form-help">
                Il calendario ripete il giorno scelto ogni settimana o mese. La stima tiene conto
                del saldo e delle ricariche già in viaggio. Non vengono creati movimenti automatici.
              </p>
              <label className="payment-checkbox">
                <input name="active" type="checkbox" defaultChecked={rule?.active ?? true} />{" "}
                Reintegro attivo
              </label>
              <div className="flex gap-2">
                <Button disabled={disabled}>Salva reintegro</Button>
                <Button type="button" variant="ghost" onClick={() => setRuleEditor(null)}>
                  Annulla
                </Button>
              </div>
            </form>
          )}
        </PersonalFormDialog>
      </section>
    </>
  );
}

type Action =
  | { kind: "settle"; cardId: string; dueDate: string; amount: number }
  | { kind: "topup"; ruleId: string; occurrenceDate: string; amount: number }
  | { kind: "receive"; transferId: string; sentDate: string };
export function PaymentActivity({
  state,
  send,
  disabled,
  accountId,
}: Props & { accountId?: string | undefined }) {
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const today = personalToday();
  const statements = creditCardStatements(state).filter(
    (s) => !accountId || s.accountId === accountId,
  );
  const rules = state.topUpRules.filter(
    (r) => r.active && (!accountId || r.accountId === accountId || r.destinationId === accountId),
  );
  const transit = state.topUpTransfers.filter(
    (t) =>
      t.status === "in_transit" &&
      (!accountId || t.accountId === accountId || t.destinationId === accountId),
  );
  const forecast = paymentAccountForecast(state, today).filter(
    (f) => !accountId || f.accountId === accountId,
  );
  if (!state.creditCards.length && !state.topUpRules.length) return null;
  return (
    <>
      {forecast.length > 0 && (
        <section className="account-page-summary">
          <h2>Addebiti previsti sui conti</h2>
          <p className="form-help">
            Rate e spese note dei prossimi 30 giorni, saldi carta scaduti e in scadenza, più il
            prossimo reintegro stimato. Le entrate future non sono incluse; le ricariche non sono
            nuove spese.
          </p>
          <ul className="personal-items">
            {forecast.map((f) => (
              <li key={f.accountId}>
                <div className="payment-item-main">
                  <strong>{accountName(state, f.accountId)}</strong>
                  <p className="form-help">
                    Saldo attuale {money(f.balanceCents)} · Addebiti {money(f.outflowCents)}
                  </p>
                  <p className={f.projectedCents < 0 ? "form-error" : "form-help"}>
                    {f.projectedCents < 0 ? "Liquidità da integrare: " : "Dopo gli addebiti: "}
                    {money(Math.abs(f.projectedCents))}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {statements.length > 0 && (
        <section className="account-page-summary">
          <h2>Carte da saldare</h2>
          <ul className="personal-items">
            {statements.map((s) => (
              <li key={`${s.cardId}:${s.dueDate}`} className="payment-row">
                <div className="payment-item-main">
                  <strong>{state.creditCards.find((c) => c.id === s.cardId)?.name}</strong>
                  <p className="form-help">
                    Addebito il {date(s.dueDate)} · {accountName(state, s.accountId)}
                  </p>
                  <p className="form-help">
                    Chiusura {date(s.closingDate)} · {s.purchaseIds.length} registrazioni · Già
                    incluso negli impegni
                  </p>
                </div>
                <strong>{money(s.amountCents)}</strong>
                <Button
                  size="sm"
                  disabled={disabled || s.closingDate > today}
                  onClick={() => {
                    setError("");
                    setAction({
                      kind: "settle",
                      cardId: s.cardId,
                      dueDate: s.dueDate,
                      amount: s.amountCents,
                    });
                  }}
                >
                  Registra saldo carta
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(rules.length > 0 || transit.length > 0) && (
        <section className="account-page-summary">
          <h2>Ricariche tra conti</h2>
          <p className="form-help">
            Le stime cambiano con spese e denaro ricevuto. Conferma soltanto addebiti e accrediti
            realmente avvenuti.
          </p>
          <ul className="personal-items">
            {rules.map((r) => {
              const p = topUpPreview(state, r, today);
              return (
                <li key={r.id} className="payment-row">
                  <div className="payment-item-main">
                    <strong>{r.name}</strong>
                    <p className="form-help">
                      {accountName(state, r.accountId)} → {accountName(state, r.destinationId)} ·
                      Prevista {date(p.occurrenceDate)}
                    </p>
                    <p className="form-help">
                      Obiettivo {money(r.targetCents)} ·{" "}
                      {p.amountCents
                        ? "Importo stimato"
                        : "Nessun reintegro necessario al saldo attuale"}
                    </p>
                  </div>
                  <strong>{money(p.amountCents)}</strong>
                  <Button
                    size="sm"
                    disabled={disabled || p.amountCents === 0 || p.occurrenceDate > today}
                    onClick={() => {
                      setError("");
                      setAction({
                        kind: "topup",
                        ruleId: r.id,
                        occurrenceDate: p.occurrenceDate,
                        amount: p.amountCents,
                      });
                    }}
                  >
                    Registra ricarica
                  </Button>
                </li>
              );
            })}
            {transit.map((t) => (
              <li key={t.id} className="payment-row">
                <div className="payment-item-main">
                  <strong>Ricarica in viaggio</strong>
                  <p className="form-help">
                    {accountName(state, t.accountId)} → {accountName(state, t.destinationId)} ·
                    Inviata {date(t.sentDate)}
                  </p>
                </div>
                <strong>{money(t.amountCents)}</strong>
                <Button
                  size="sm"
                  disabled={disabled}
                  onClick={() => {
                    setError("");
                    setAction({ kind: "receive", transferId: t.id, sentDate: t.sentDate });
                  }}
                >
                  Conferma arrivo
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {action && (
        <PersonalFormDialog
          open={Boolean(action)}
          onOpenChange={(open) => {
            if (!open) setAction(null);
          }}
          disabled={disabled}
          error={error}
          title={
            action.kind === "settle"
              ? "Conferma addebito carta"
              : action.kind === "receive"
                ? "Conferma accredito ricarica"
                : "Registra ricarica tra conti"
          }
        >
          <form
            key={JSON.stringify(action)}
            className="dialog-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              const d = new FormData(e.currentTarget);
              try {
                const op: FinanceCommand["operation"] =
                  action.kind === "settle"
                    ? {
                        type: "settleCreditCard",
                        settlementId: crypto.randomUUID(),
                        cardId: action.cardId,
                        dueDate: action.dueDate,
                        amountCents: action.amount,
                        date: String(d.get("date")),
                      }
                    : action.kind === "receive"
                      ? {
                          type: "receiveTopUp",
                          transferId: action.transferId,
                          date: String(d.get("date")),
                        }
                      : {
                          type: "startTopUp",
                          transferId: crypto.randomUUID(),
                          ruleId: action.ruleId,
                          occurrenceDate: action.occurrenceDate,
                          date: String(d.get("date")),
                          amountCents: parseEuroInput(String(d.get("amount"))),
                          received: d.get("received") === "on",
                        };
                if (await send(op)) setAction(null);
                else
                  setError(
                    "Salvataggio non riuscito. Chiudi il modulo per verificare la richiesta.",
                  );
              } catch (e) {
                setError(e instanceof Error ? e.message : "Dati non validi");
              }
            }}
          >
            {action.kind === "settle" && (
              <p>
                Confermi un addebito di {money(action.amount)}. Il debito si chiude: non viene
                registrata un’altra spesa.
              </p>
            )}
            {action.kind === "topup" && (
              <>
                <label className="field">
                  Importo effettivo della ricarica (€)
                  <input
                    name="amount"
                    className="form-input"
                    inputMode="decimal"
                    required
                    defaultValue={(action.amount / 100).toFixed(2)}
                  />
                </label>
                <label className="payment-checkbox">
                  <input name="received" type="checkbox" /> Già accreditata anche sul conto di
                  destinazione
                </label>
                <p className="form-help">
                  Lascia deselezionato se il denaro è ancora in viaggio. Usa questo percorso al
                  posto di un trasferimento generico per la stessa ricarica.
                </p>
              </>
            )}
            <label className="field">
              {action.kind === "receive" ? "Data accredito" : "Data addebito"}
              <input
                name="date"
                className="form-input"
                type="date"
                required
                min={
                  action.kind === "receive"
                    ? action.sentDate
                    : action.kind === "topup"
                      ? action.occurrenceDate
                      : state.startDate
                }
                max={today}
                defaultValue={today}
              />
            </label>
            <div className="flex gap-2">
              <Button disabled={disabled}>Conferma registrazione</Button>
              <Button type="button" variant="ghost" onClick={() => setAction(null)}>
                Annulla
              </Button>
            </div>
          </form>
        </PersonalFormDialog>
      )}
    </>
  );
}

export function PaymentHistory({
  state,
  send,
  disabled,
  filter = "",
  query = "",
}: Props & { filter?: string; query?: string }) {
  const [voiding, setVoiding] = useState<{
    type: "voidCardPurchase" | "voidCardSettlement" | "voidTopUp";
    id: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(25);
  const pending = new Set(pendingCardPurchases(state).map((p) => p.id));
  const rows = [
    ...state.cardPurchases.map((p) => {
      const card = state.creditCards.find((c) => c.id === p.cardId);
      return {
        id: p.id,
        date: p.date,
        description: p.description,
        accountId: card?.accountId ?? "",
        destinationId: null,
        cardId: p.cardId,
        label: `${card?.name} · ${p.origin === "opening" ? "Debito iniziale" : "Acquisto carta"} · Addebito ${date(p.dueDate)}${p.voidedAt ? " · Stornato" : pending.has(p.id) ? " · Da saldare" : " · Saldato"}`,
        amount: p.amountCents,
        action: !p.voidedAt && pending.has(p.id) ? ("voidCardPurchase" as const) : null,
      };
    }),
    ...state.cardSettlements.map((t) => ({
      id: t.id,
      date: t.date,
      description: `Saldo ${state.creditCards.find((c) => c.id === t.cardId)?.name}`,
      accountId: t.accountId,
      destinationId: null,
      cardId: t.cardId,
      label: `${accountName(state, t.accountId)} · Regolamento debito, non nuova spesa${t.voidedAt ? " · Stornato" : ""}`,
      amount: t.amountCents,
      action:
        !t.voidedAt && !state.snapshots.some((s) => s.movementIds.includes(t.id))
          ? ("voidCardSettlement" as const)
          : null,
    })),
    ...state.topUpTransfers.map((t) => ({
      id: t.id,
      date: t.sentDate,
      description: state.topUpRules.find((r) => r.id === t.ruleId)?.name ?? "Ricarica",
      accountId: t.accountId,
      destinationId: t.destinationId,
      cardId: null,
      label: `${accountName(state, t.accountId)} → ${accountName(state, t.destinationId)} · Trasferimento · ${t.status === "received" ? `Arrivato ${date(t.receivedDate!)}` : t.status === "voided" ? "Stornato" : "In viaggio"}`,
      amount: t.amountCents,
      action:
        t.status !== "voided" && !state.snapshots.some((s) => s.movementIds.includes(t.id))
          ? ("voidTopUp" as const)
          : null,
    })),
  ]
    .filter(
      (r) =>
        (!filter ||
          (filter.startsWith("card:")
            ? r.cardId === filter.slice(5)
            : r.accountId === filter || r.destinationId === filter)) &&
        `${r.description} ${r.label}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  if (!rows.length) return null;
  return (
    <section className="account-page-summary">
      <h2>Acquisti carta, saldi e ricariche</h2>
      <p className="form-help">
        Gli acquisti sono spese; i saldi carta chiudono un debito e le ricariche spostano denaro.
        Gli importi non vanno sommati come nuove uscite.
      </p>
      <ul className="personal-items">
        {rows.slice(0, shown).map((r) => (
          <li key={r.id} className="payment-row">
            <div className="payment-item-main">
              <strong>{r.description}</strong>
              <p className="form-help">
                {date(r.date)} · {r.label}
              </p>
            </div>
            <strong>{money(r.amount)}</strong>
            {r.action && (
              <Button
                disabled={disabled}
                variant="ghost"
                size="sm"
                onClick={() => setVoiding({ type: r.action!, id: r.id })}
              >
                Storna
              </Button>
            )}
          </li>
        ))}
      </ul>
      {rows.length > shown && (
        <Button variant="outline" onClick={() => setShown((n) => n + 25)}>
          Mostra altre registrazioni
        </Button>
      )}
      <PersonalFormDialog
        open={Boolean(voiding)}
        onOpenChange={(open) => {
          if (!open) setVoiding(null);
        }}
        title="Storna registrazione"
        error={error}
        disabled={disabled}
      >
        {voiding && (
          <form
            className="dialog-form consequence"
            onSubmit={async (e) => {
              e.preventDefault();
              const reason = String(new FormData(e.currentTarget).get("reason"));
              const op: FinanceCommand["operation"] =
                voiding.type === "voidCardPurchase"
                  ? { type: voiding.type, purchaseId: voiding.id, reason }
                  : voiding.type === "voidCardSettlement"
                    ? { type: voiding.type, settlementId: voiding.id, reason }
                    : { type: voiding.type, transferId: voiding.id, reason };
              if (await send(op)) setVoiding(null);
              else
                setError("Salvataggio non riuscito. Chiudi il modulo per verificare la richiesta.");
            }}
          >
            <p>
              Lo storico rimane conservato. Usa lo storno per correggere un inserimento, non per
              registrare un rimborso del negoziante.
            </p>
            <label className="field">
              Motivo dello storno
              <input name="reason" className="form-input" required maxLength={500} />
            </label>
            <div className="flex gap-2">
              <Button disabled={disabled} variant="destructive">
                Conferma storno
              </Button>
              <Button type="button" variant="ghost" onClick={() => setVoiding(null)}>
                Annulla
              </Button>
            </div>
          </form>
        )}
      </PersonalFormDialog>
    </section>
  );
}
