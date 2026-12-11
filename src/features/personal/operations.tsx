import { FundTransfer } from "./fund-transfer";
import { ManagementPanel } from "./space-editors";
import { PersonalFormDialog } from "./form-dialog";
import { FundContributionsSummary, FundContributionSettings } from "./fund-contributions";
import { PaymentSettings, PaymentActivity, PaymentHistory } from "./payment-tools";
import { AccountIcon } from "./account-icon";
import { accountColorStyle } from "./account-color-style";
import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Wallet, Shapes, LayoutDashboard, List, CheckCheck, Plus, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  accountBalanceCents,
  persistentFundBalanceCents,
  fundSupportsGroup,
  recurringDates,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
import { euro } from "../finance/model";
import { personalToday, parseEuroInput } from "./client";
type Props = {
  state: PersistentWorkspace;
  send: (operation: FinanceCommand["operation"]) => Promise<boolean>;
  disabled: boolean;
  summary: ReactNode;
  saveError?: string | undefined;
};
const money = (cents: number) => euro(cents / 100, 2);
const date = (value: string) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`));
export function PersonalOperations({ state, send, disabled, summary, saveError }: Props) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const page = pathname.startsWith("/conti")
    ? "accounts"
    : pathname === "/fondi"
      ? "funds"
      : pathname === "/movimenti"
        ? "movements"
        : pathname === "/verifica"
          ? "reconcile"
          : pathname === "/gestione"
            ? "manage"
            : "overview";
  const accounts = state.accounts.filter((a) => !a.archived),
    funds = state.funds.filter((f) => !f.archived);
  const detail = pathname.startsWith("/conti/") ? decodeURIComponent(pathname.slice(7)) : null;
  const [operationDialog, setOperationDialog] = useState<string | null>(null);
  const [editor, setEditor] = useState(false),
    [error, setError] = useState(""),
    [filter, setFilter] = useState(detail ?? ""),
    [query, setQuery] = useState(""),
    [shown, setShown] = useState(25);
  const [kind, setKind] = useState("expense"),
    [source, setSource] = useState(accounts[0]?.id ?? ""),
    [payment, setPayment] = useState("");
  const [undo, setUndo] = useState<string | null>(null);
  const [dueShown, setDueShown] = useState(10);
  const [cardId, setCardId] = useState(state.creditCards.find((c) => c.active)?.id ?? "");
  const selectedCard = state.creditCards.find((c) => c.id === cardId);
  const selected = accounts.find(
    (a) => a.id === (kind === "card_purchase" ? selectedCard?.accountId : source),
  );
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;
  const corrected = new Set(state.corrections.map((c) => c.movementId));
  const active = state.movements.filter((m) => !corrected.has(m.id));
  const end = new Date(`${personalToday()}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 29);
  const dues = [
    ...state.liabilities
      .filter((l) => !l.archived)
      .flatMap((l) =>
        l.installments
          .filter((i) => !active.some((m) => m.installmentId === i.id))
          .map((i) => ({
            key: `i:${i.id}`,
            label: l.description,
            accountId: i.accountId,
            fundId: i.fundId,
            amount: i.amountCents,
            due: i.dueDate,
            installmentId: i.id,
            recurringId: null,
            cardId: null as string | null | undefined,
            occurrenceDate: null,
          })),
      ),
    ...state.recurringRules
      .filter((r) => !r.archived)
      .flatMap((r) =>
        recurringDates(
          r.firstDate,
          personalToday(),
          end.toISOString().slice(0, 10),
          r.frequency,
          r.endedOn,
        )
          .filter(
            (d) =>
              !active.some((m) => m.recurringId === r.id && m.occurrenceDate === d) &&
              !state.cardPurchases.some(
                (p) => !p.voidedAt && p.recurringId === r.id && p.occurrenceDate === d,
              ),
          )
          .map((d) => ({
            key: `r:${r.id}:${d}`,
            label: r.description,
            accountId: r.accountId,
            fundId: r.fundId,
            amount: r.amountCents,
            due: d,
            installmentId: null,
            recurringId: r.id,
            cardId: r.cardId,
            occurrenceDate: d,
          })),
      ),
  ].sort((a, b) => a.due.localeCompare(b.due));
  const due = dues.find((d) => d.key === payment);
  async function submit(
    event: React.FormEvent<HTMLFormElement>,
    operation: (data: FormData) => FinanceCommand["operation"],
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    try {
      if (await send(operation(new FormData(form)))) {
        form.reset();
        setEditor(false);
        setPayment("");
        setUndo(null);
        setOperationDialog(null);
      } else
        setError(
          saveError || "Salvataggio non riuscito. Chiudi il modulo per verificare la richiesta.",
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dati non validi.");
    }
  }
  const movements = state.movements
    .filter(
      (m) =>
        (!(detail || filter) ||
          m.accountId === (detail || filter) ||
          m.destinationId === (detail || filter)) &&
        m.description.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const movementList = (
    <>
      <div className="form-two">
        <label className="field">
          Cerca movimento
          <input
            className="form-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(25);
            }}
          />
        </label>
        {!detail && (
          <label className="field">
            Conto
            <select
              className="form-select"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setShown(25);
              }}
            >
              <option value="">Tutti i conti</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
              {state.creditCards.map((c) => (
                <option key={c.id} value={`card:${c.id}`}>
                  Carta · {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <ul className="personal-items">
        {movements.slice(0, shown).map((m) => (
          <li key={m.id} className="operating-movement">
            {accounts.find((a) => a.id === m.accountId) && (
              <AccountIcon account={accounts.find((a) => a.id === m.accountId)!} />
            )}
            <div>
              <strong>{m.description}</strong>
              <p className="form-help">
                {date(m.date)} · {name(m.accountId)}
                {m.destinationId ? ` → ${name(m.destinationId)}` : ""}
                {m.fundId || m.fundTransfer
                  ? ` · ${funds.find((f) => f.id === (m.fundId ?? m.fundTransfer?.fundId))?.name ?? "Salvadanaio"}`
                  : ""}{" "}
                ·{" "}
                {corrected.has(m.id)
                  ? "Stornato"
                  : state.snapshots.some((s) => s.movementIds.includes(m.id))
                    ? "Riconciliato"
                    : "Confermato"}
              </p>
            </div>
            <strong>
              {m.kind === "income" || m.destinationId === (detail || filter)
                ? "+"
                : m.kind === "transfer" && !(detail || filter)
                  ? "↔ "
                  : "−"}
              {money(m.amountCents)}
            </strong>
            {!corrected.has(m.id) && !state.snapshots.some((s) => s.movementIds.includes(m.id)) && (
              <Button variant="ghost" size="sm" disabled={disabled} onClick={() => setUndo(m.id)}>
                Storna
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!movements.length && <p>Nessun movimento diretto sul conto per questi filtri.</p>}
      {movements.length > shown && (
        <Button variant="outline" onClick={() => setShown((n) => n + 25)}>
          Mostra altri 25
        </Button>
      )}
    </>
  );
  return (
    <>
      <nav className="personal-navigation" aria-label="Navigazione principale">
        {[
          { to: "/" as const, name: "Panoramica", Icon: LayoutDashboard },
          { to: "/conti" as const, name: "Conti", Icon: Wallet },
          { to: "/fondi" as const, name: "Salvadanai", Icon: Shapes },
          { to: "/movimenti" as const, name: "Movimenti", Icon: List },
          { to: "/verifica" as const, name: "Verifica saldi", Icon: CheckCheck },
          { to: "/gestione" as const, name: "Gestione", Icon: Settings },
        ].map(({ to, name, Icon }) => (
          <Button asChild key={to} variant="outline">
            <Link to={to} activeProps={{ "aria-current": "page" }}>
              <Icon size={16} aria-hidden="true" />
              {name}
            </Link>
          </Button>
        ))}
      </nav>
      <div className="personal-toolbar">
        <h1>
          {
            {
              manage: "Gestisci il tuo spazio",
              overview: "Il tuo denaro, oggi",
              accounts: detail ? name(detail) : "I tuoi conti",
              funds: "I tuoi salvadanai",
              movements: "Movimenti",
              reconcile: "Verifica i saldi",
            }[page]
          }
        </h1>
        <Button
          disabled={disabled || !accounts.length}
          onClick={() => {
            setError("");
            setEditor((v) => !v);
            setPayment("");
          }}
        >
          <Plus size={16} />
          Nuovo movimento
        </Button>
      </div>
      {error && !editor && !undo && !operationDialog && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <fieldset className="setup-editor" disabled={disabled} aria-label="Operazioni personali">
        {editor && (
          <PersonalFormDialog
            open={editor}
            onOpenChange={setEditor}
            title="Registra un movimento"
            disabled={disabled}
            error={error || saveError}
          >
            <form
              className="dialog-form"
              onSubmit={(e) =>
                submit(e, (d) =>
                  kind === "card_purchase"
                    ? {
                        type: "recordCardPurchase",
                        purchase: {
                          id: crypto.randomUUID(),
                          cardId,
                          date: String(d.get("date")),
                          description: String(d.get("description")),
                          amountCents: parseEuroInput(String(d.get("amount"))),
                          fundId: due ? due.fundId : String(d.get("fund") ?? "") || null,
                          recurringId: due?.recurringId ?? null,
                          occurrenceDate: due?.occurrenceDate ?? null,
                        },
                      }
                    : {
                        type: "recordMovement",
                        movement: {
                          id: crypto.randomUUID(),
                          accountId: due?.accountId ?? source,
                          destinationId: kind === "transfer" ? String(d.get("destination")) : null,
                          kind: kind as "expense" | "income" | "transfer",
                          date: String(d.get("date")),
                          amountCents: parseEuroInput(String(d.get("amount"))),
                          description: String(d.get("description")),
                          fundId:
                            kind === "expense"
                              ? due
                                ? due.fundId
                                : String(d.get("fund") ?? "") || null
                              : null,
                          installmentId: due?.installmentId ?? null,
                          recurringId: due?.recurringId ?? null,
                          occurrenceDate: due?.occurrenceDate ?? null,
                        },
                      },
                )
              }
            >
              <label className="field">
                Tipo
                <select
                  className="form-select"
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value);
                    setPayment("");
                  }}
                >
                  <option value="expense">Uscita</option>
                  <option value="card_purchase" disabled={!state.creditCards.some((c) => c.active)}>
                    Acquisto con carta di credito
                  </option>
                  <option value="income">Entrata</option>
                  <option value="transfer">Trasferimento concluso</option>
                </select>
              </label>
              {kind === "card_purchase" ? (
                <label className="field">
                  Carta di credito
                  <select
                    className="form-select"
                    value={cardId}
                    required
                    onChange={(e) => {
                      setCardId(e.target.value);
                      setPayment("");
                    }}
                  >
                    <option value="" disabled>
                      Scegli una carta
                    </option>
                    {state.creditCards
                      .filter((c) => c.active)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              ) : (
                <label className="field">
                  Conto di origine
                  <select
                    className="form-select"
                    value={source}
                    disabled={Boolean(due)}
                    onChange={(e) => {
                      setSource(e.target.value);
                      setPayment("");
                    }}
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {kind === "transfer" && (
                <>
                  <p className="form-help">
                    Per trasferire dalla riserva alle spese usa “Preleva dalla riserva” nella pagina
                    Conti. Registra qui solo trasferimenti già conclusi.
                  </p>
                  <label className="field">
                    Conto di destinazione
                    <select name="destination" className="form-select" required>
                      {accounts
                        .filter((a) => a.id !== source && a.role === selected?.role)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              )}
              {(kind === "expense" || kind === "card_purchase") && (
                <>
                  <label className="field">
                    Rata o ricorrenza pagata
                    <select
                      className="form-select"
                      value={payment}
                      onChange={(e) => setPayment(e.target.value)}
                    >
                      <option value="">Spesa libera</option>
                      {dues
                        .filter(
                          (d) =>
                            d.accountId === selected?.id &&
                            (kind === "card_purchase"
                              ? Boolean(d.recurringId) &&
                                (d.cardId === cardId || d.cardId === undefined)
                              : !d.cardId),
                        )
                        .map((d) => (
                          <option key={d.key} value={d.key}>
                            {d.label} · {date(d.due)} · {money(d.amount)}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!due && (
                    <label className="field">
                      Salvadanaio
                      <select
                        name="fund"
                        className="form-select"
                        key={kind === "card_purchase" ? cardId : source}
                      >
                        <option value="">Senza salvadanaio</option>
                        {funds
                          .filter((f) => selected && fundSupportsGroup(state, f.id, selected.role))
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              <label className="field">
                Descrizione
                <input
                  name="description"
                  className="form-input"
                  required
                  maxLength={200}
                  key={`desc-${payment}`}
                  defaultValue={due?.label ?? ""}
                />
              </label>
              <div className="form-two">
                <label className="field">
                  Importo (€)
                  <input
                    name="amount"
                    inputMode="decimal"
                    className="form-input"
                    required
                    key={`amount-${payment}`}
                    defaultValue={due ? (due.amount / 100).toFixed(2) : ""}
                  />
                </label>
                <label className="field">
                  Data movimento
                  <input
                    type="date"
                    name="date"
                    className="form-input"
                    required
                    min={state.startDate}
                    max={personalToday()}
                    defaultValue={personalToday()}
                  />
                </label>
              </div>
              <p className="form-help">
                Conferma solo operazioni realmente avvenute. Il collegamento alla rata o ricorrenza
                evita di contarne due volte l’impegno.
              </p>
              <Button>Salva movimento</Button>
            </form>
          </PersonalFormDialog>
        )}
        {undo && (
          <PersonalFormDialog
            open={Boolean(undo)}
            onOpenChange={(open) => {
              if (!open) setUndo(null);
            }}
            title="Storna movimento"
            disabled={disabled}
            error={error || saveError}
          >
            <p>
              Il movimento originale rimane nello storico. I suoi effetti vengono annullati,
              compresa l’eventuale copertura o scadenza pagata.
            </p>
            <form
              className="dialog-form"
              onSubmit={(e) =>
                submit(e, (d) => ({
                  type: "correctMovement",
                  movementId: undo,
                  reason: String(d.get("reason")),
                  replacement: null,
                }))
              }
            >
              <label className="field">
                Motivo dello storno
                <input name="reason" className="form-input" required maxLength={500} />
              </label>
              <Button variant="destructive">Conferma storno</Button>
              <Button type="button" variant="outline" onClick={() => setUndo(null)}>
                Annulla
              </Button>
            </form>
          </PersonalFormDialog>
        )}
        {page === "manage" && (
          <ManagementPanel state={state} send={send} disabled={disabled} saveError={saveError} />
        )}
        {page === "overview" && (
          <>
            {summary}
            <FundContributionsSummary state={state} />
            <PaymentActivity state={state} send={send} disabled={disabled} />
            <section className="account-page-summary">
              <h2>Rate residue e prossime spese</h2>
              <ul className="personal-items">
                {dues.slice(0, dueShown).map((d) => (
                  <li key={d.key}>
                    <div>
                      {d.label}
                      <p className="form-help">
                        {date(d.due)} · {name(d.accountId)}
                      </p>
                    </div>
                    <strong>{money(d.amount)}</strong>
                    <Button
                      size="sm"
                      onClick={() => {
                        setSource(d.accountId);
                        setKind(d.cardId ? "card_purchase" : "expense");
                        setCardId(d.cardId ?? "");
                        setPayment(d.key);
                        setEditor(true);
                      }}
                    >
                      Registra pagamento
                    </Button>
                  </li>
                ))}
              </ul>
              {dues.length > dueShown && (
                <Button variant="outline" onClick={() => setDueShown((n) => n + 10)}>
                  Mostra altre scadenze
                </Button>
              )}
              {!dues.length && <p>Nessuna scadenza registrata.</p>}
            </section>
          </>
        )}
        {page === "accounts" && (
          <>
            <div className="accounts-grid">
              {accounts
                .filter((a) => !detail || a.id === detail)
                .map((a) => (
                  <section
                    className="account-page-summary"
                    style={accountColorStyle(a.color)}
                    key={a.id}
                  >
                    <AccountIcon account={a} />
                    <h2>
                      <Link to="/conti/$accountId" params={{ accountId: a.id }}>
                        {a.name}
                      </Link>
                    </h2>
                    <strong className="amount">{money(accountBalanceCents(state, a.id))}</strong>
                    <p>
                      {a.role === "operativo" ? "Per le spese" : "In riserva"} · {a.access}
                    </p>
                    <p className="form-help">
                      {state.snapshots.filter((s) => s.accountId === a.id).at(-1)
                        ? `Verificato il ${date(state.snapshots.filter((s) => s.accountId === a.id).at(-1)!.date)}`
                        : "Saldo da verificare"}
                    </p>
                    <Button asChild variant="outline">
                      <Link to="/verifica">Verifica saldo</Link>
                    </Button>
                  </section>
                ))}
            </div>
            {!detail && (
              <PaymentSettings
                state={state}
                send={send}
                disabled={disabled}
                saveError={saveError}
              />
            )}
            <PaymentActivity
              state={state}
              send={send}
              disabled={disabled}
              accountId={detail ?? undefined}
            />
            {detail && (
              <section className="account-page-summary">
                <h2>Movimenti del conto</h2>
                {movementList}
                <PaymentHistory
                  state={state}
                  send={send}
                  disabled={disabled}
                  filter={detail}
                  query={query}
                />
              </section>
            )}
            <section className="account-page-summary">
              <h2>Preleva dalla riserva</h2>
              <p>
                Registra il prelievo: non viene inviato alcun ordine alla banca. Il denaro diventa
                disponibile per le spese solo dopo la conferma di arrivo.
              </p>
              <Button
                variant="outline"
                disabled={disabled}
                onClick={() => {
                  setError("");
                  setOperationDialog("reserve");
                }}
              >
                <Plus size={16} /> Nuovo prelievo
              </Button>
              <PersonalFormDialog
                open={operationDialog === "reserve"}
                onOpenChange={(open) => {
                  if (!open) setOperationDialog(null);
                }}
                title="Preleva dalla riserva"
                disabled={disabled}
                error={error || saveError}
              >
                <form
                  className="dialog-form"
                  onSubmit={(e) =>
                    submit(e, (d) => ({
                      type: "requestReserveTransfer",
                      transferId: crypto.randomUUID(),
                      accountId: String(d.get("source")),
                      destinationId: String(d.get("destination")),
                      amountCents: parseEuroInput(String(d.get("amount"))),
                      expectedDate: String(d.get("expected")) || null,
                    }))
                  }
                >
                  <label className="field">
                    Dalla riserva
                    <select name="source" className="form-select" required>
                      {accounts
                        .filter((a) => a.role === "riserva")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field">
                    Al conto per le spese
                    <select name="destination" className="form-select" required>
                      {accounts
                        .filter((a) => a.role === "operativo")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field">
                    Importo da prelevare (€)
                    <input className="form-input" name="amount" inputMode="decimal" required />
                  </label>
                  <label className="field">
                    Arrivo previsto (facoltativo)
                    <input
                      name="expected"
                      type="date"
                      className="form-input"
                      min={personalToday()}
                    />
                  </label>
                  <Button
                    disabled={
                      !accounts.some((a) => a.role === "riserva") ||
                      !accounts.some((a) => a.role === "operativo")
                    }
                  >
                    Registra richiesta
                  </Button>
                </form>
              </PersonalFormDialog>
              <ul className="personal-items">
                {state.reserveTransfers.map((t) => (
                  <li key={t.id}>
                    <div>
                      {name(t.accountId)} → {name(t.destinationId)}
                      <p className="form-help">
                        {
                          {
                            requested: "Richiesto",
                            in_transit: "In viaggio",
                            received: "Arrivato",
                            cancelled: "Annullato",
                          }[t.status]
                        }
                      </p>
                    </div>
                    <strong>{money(t.amountCents)}</strong>
                    {t.status === "requested" && (
                      <>
                        <Button
                          size="sm"
                          onClick={() =>
                            send({
                              type: "advanceReserveTransfer",
                              transferId: t.id,
                              action: "send",
                            })
                          }
                        >
                          Conferma uscita
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            send({
                              type: "advanceReserveTransfer",
                              transferId: t.id,
                              action: "cancel",
                            })
                          }
                        >
                          Annulla
                        </Button>
                      </>
                    )}
                    {t.status === "in_transit" && (
                      <Button
                        size="sm"
                        onClick={() =>
                          send({
                            type: "advanceReserveTransfer",
                            transferId: t.id,
                            action: "receive",
                          })
                        }
                      >
                        Conferma arrivo
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
        {page === "funds" &&
          funds.map((f) => (
            <section className="account-page-summary" key={f.id}>
              <h2>{f.name}</h2>
              <strong className="amount">{money(persistentFundBalanceCents(state, f.id))}</strong>
              <p>
                Gruppo predefinito:{" "}
                {f.role === "operativo" ? "Conti per le spese" : "Risparmi in riserva"}
                {f.targetCents ? ` · Obiettivo ${money(f.targetCents)}` : ""}
                {f.targetDate ? ` entro il ${date(f.targetDate)}` : ""}
              </p>
              <p className="form-help">
                Nei conti per le spese:{" "}
                {money(persistentFundBalanceCents(state, f.id, "operativo"))} · In riserva:{" "}
                {money(persistentFundBalanceCents(state, f.id, "riserva"))}
              </p>
              <FundTransfer
                state={state}
                fundId={f.id}
                send={send}
                disabled={disabled}
                saveError={saveError}
              />
              <FundContributionSettings
                state={state}
                fundId={f.id}
                send={send}
                disabled={disabled}
              />
              <Button
                variant="outline"
                disabled={disabled}
                onClick={() => {
                  setError("");
                  setOperationDialog(`fund:${f.id}`);
                }}
              >
                <Plus size={16} /> Gestisci accantonamento
              </Button>
              <PersonalFormDialog
                open={operationDialog === `fund:${f.id}`}
                onOpenChange={(open) => {
                  if (!open) setOperationDialog(null);
                }}
                title={`Accantonamento · ${f.name}`}
                disabled={disabled}
                error={error || saveError}
              >
                <form
                  className="dialog-form"
                  onSubmit={(e) =>
                    submit(e, (d) => ({
                      type: "allocateFund",
                      fundId: f.id,
                      role: String(d.get("role")) as "operativo" | "riserva",
                      amountCents: parseEuroInput(String(d.get("amount"))),
                      date: personalToday(),
                    }))
                  }
                >
                  <label className="field">
                    Gruppo di conti
                    <select className="form-select" name="role" defaultValue={f.role}>
                      <option value="operativo">Conti per le spese</option>
                      <option value="riserva">Risparmi in riserva</option>
                    </select>
                  </label>
                  <label className="field">
                    Importo da accantonare o liberare (€)
                    <input name="amount" className="form-input" inputMode="decimal" required />
                  </label>
                  <p className="form-help">
                    Positivo per accantonare, negativo per liberare denaro. I saldi dei conti non
                    cambiano.
                  </p>
                  <Button>Salva accantonamento</Button>
                </form>
              </PersonalFormDialog>
              <details>
                <summary>Storico del salvadanaio</summary>
                <ul className="personal-items">
                  {[
                    ...state.openingEntries.filter((e) => e.fundId === f.id),
                    ...state.fundEntries.filter((e) => e.fundId === f.id),
                  ].map((e) => (
                    <li key={e.id}>
                      {date(e.date)} ·{" "}
                      {"contributionRuleId" in e &&
                      e.contributionRuleId &&
                      "scheduledDate" in e &&
                      e.scheduledDate
                        ? `Accantonamento automatico · quota del ${date(e.scheduledDate)}`
                        : "movementId" in e &&
                            e.movementId &&
                            state.movements.some((m) => m.id === e.movementId && m.fundTransfer)
                          ? e.kind === "reversal"
                            ? "Storno trasferimento e accantonamento"
                            : `Trasferimento e accantonamento · ${"role" in e && e.role === "riserva" ? "Riserva" : "Conti per le spese"}`
                          : e.kind === "opening"
                            ? "Iniziale"
                            : e.amountCents > 0
                              ? "Accantonamento"
                              : "Utilizzo / rilascio"}
                      <strong>{money(e.amountCents)}</strong>
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          ))}
        {page === "funds" && !funds.length && <p>Non hai configurato salvadanai.</p>}
        {page === "movements" && (
          <>
            <section className="account-page-summary">{movementList}</section>
            <PaymentHistory
              key={`${filter}:${query}`}
              state={state}
              send={send}
              disabled={disabled}
              filter={filter}
              query={query}
            />
          </>
        )}
        {page === "reconcile" && (
          <>
            <section className="account-page-summary">
              <h2>Confronta il saldo con quello del conto</h2>
              <p>
                La verifica registra il saldo osservato oggi. Una differenza aggiorna il saldo
                ricostruito e rimane nello storico.
              </p>
              <Button
                variant="outline"
                disabled={disabled || !accounts.length}
                onClick={() => {
                  setError("");
                  setOperationDialog("reconcile");
                }}
              >
                <Plus size={16} /> Nuova verifica
              </Button>
              <PersonalFormDialog
                open={operationDialog === "reconcile"}
                onOpenChange={(open) => {
                  if (!open) setOperationDialog(null);
                }}
                title="Verifica saldo"
                disabled={disabled}
                error={error || saveError}
              >
                <form
                  className="dialog-form"
                  onSubmit={(e) =>
                    submit(e, (d) => ({
                      type: "reconcile",
                      accountId: String(d.get("account")),
                      observedCents: parseEuroInput(String(d.get("observed"))),
                      reason: String(d.get("reason")),
                    }))
                  }
                >
                  <label className="field">
                    Conto da verificare
                    <select
                      className="form-select"
                      name="account"
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    Saldo in Quadra:{" "}
                    <strong>
                      {selected ? money(accountBalanceCents(state, selected.id)) : "—"}
                    </strong>
                  </p>
                  <label className="field">
                    Saldo osservato (€)
                    <input name="observed" inputMode="decimal" className="form-input" required />
                  </label>
                  <label className="field">
                    Nota della verifica
                    <input
                      name="reason"
                      className="form-input"
                      required
                      maxLength={500}
                      placeholder="Es. saldo letto nell’app della banca"
                    />
                  </label>
                  <Button>Conferma verifica</Button>
                </form>
              </PersonalFormDialog>
            </section>
            <section className="account-page-summary">
              <h2>Verifiche precedenti</h2>
              <ul className="personal-items">
                {[...state.snapshots].reverse().map((s) => (
                  <li key={s.id}>
                    <div>
                      {name(s.accountId)} · {date(s.date)}
                      <p className="form-help">
                        {s.reason} · Prima: {money(s.registeredCents)}
                      </p>
                    </div>
                    <strong>{money(s.observedCents)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </fieldset>
    </>
  );
}
