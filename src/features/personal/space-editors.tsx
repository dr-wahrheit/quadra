import { useState, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Pencil, Trash2, Plus, Check, X, PiggyBank, CreditCard, Repeat2 } from "lucide-react";
import { PersonalFormDialog } from "./form-dialog";
import { AccountIcon } from "./account-icon";
import { AccountColorField } from "./account-color";
import { accountColorStyle } from "./account-color-style";
import { FundContributionFields, FundContributionLine } from "./fund-contributions";
import { readContributionPlan } from "./contribution-plan";
import {
  monthlyInstallmentDates,
  persistentFundBalanceCents,
  fundSupportsGroup,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
import { euro } from "../finance/model";
import { personalToday, parseEuroInput } from "./client";
export type SetupProps = {
  state: PersistentWorkspace;
  send: (op: FinanceCommand["operation"]) => Promise<boolean>;
  disabled: boolean;
  saveError?: string | undefined;
};
export function AccountSetup({ state, send, disabled, saveError }: SetupProps) {
  const operational = state.onboarding === "complete";
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const edited = state.accounts.find((a) => a.id === editing && !a.archived);
  const removed = state.accounts.find((a) => a.id === removing && !a.archived);
  const editingAccount = edited ?? null;
  const [colorRevision, setColorRevision] = useState(0);

  return (
    <section className="account-page-summary">
      <h2>I tuoi conti</h2>
      <p>
        Aggiungi dove si trova il denaro. I risparmi in riserva rimangono separati dalle spese
        quotidiane.
      </p>
      {state.accounts.some((a) => !a.archived) && <h3 className="mt-5">Conti creati</h3>}
      <ul className="personal-items setup-items">
        {state.accounts
          .filter((a) => !a.archived)
          .map((a) => (
            <li key={a.id}>
              <AccountIcon account={a} />
              <span className="setup-item-name">{a.name}</span>
              <strong>{euro(a.openingBalanceCents / 100, 2)}</strong>
              <div className="setup-account-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  className="setup-icon-action"
                  disabled={disabled}
                  onClick={(event) => {
                    opener.current = event.currentTarget;
                    setOpen(true);
                    setFailed(false);
                    setEditing(a.id);
                    setRemoving(null);
                    setError("");
                  }}
                  aria-label={`Modifica conto ${a.name}`}
                  title={`Modifica conto ${a.name}`}
                >
                  <Pencil size={18} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="setup-icon-action"
                  disabled={disabled}
                  onClick={() => {
                    setRemoving(a.id);
                    setEditing(null);
                    setError("");
                  }}
                  aria-label={`Rimuovi conto ${a.name}`}
                  title={`Rimuovi conto ${a.name}`}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
      </ul>
      {removed && (
        <div className="consequence" role="group" aria-label="Conferma rimozione conto">
          <strong>Rimuovere {removed.name} dalla configurazione?</strong>
          <p>
            Il suo saldo iniziale non sarà più incluso nel patrimonio. Salvadanai e impegni
            collegati restano protetti.
          </p>
          <div className="flex gap-2 mt-3">
            <Button
              disabled={disabled}
              variant="destructive"
              onClick={async () => {
                if (
                  await send({
                    type: operational ? "archiveAccount" : "removeSetupAccount",
                    accountId: removed.id,
                  })
                )
                  setRemoving(null);
              }}
            >
              <Trash2 size={14} aria-hidden="true" /> Conferma rimozione
            </Button>
            <Button disabled={disabled} variant="outline" onClick={() => setRemoving(null)}>
              Annulla
            </Button>
          </div>
        </div>
      )}
      <Button
        variant="outline"
        disabled={disabled}
        onClick={(event) => {
          opener.current = event.currentTarget;
          setEditing(null);
          setRemoving(null);
          setError("");
          setFailed(false);
          setOpen(true);
        }}
      >
        <Plus size={16} aria-hidden="true" /> Aggiungi conto
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="personal-form-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {editingAccount ? `Modifica ${editingAccount.name}` : "Nuovo conto"}
            </DialogTitle>
            <DialogDescription>
              {operational
                ? "Per un nuovo conto indica il saldo di oggi. Per correggere il saldo di un conto esistente usa Verifica saldi; data, saldo iniziale e gruppo restano protetti."
                : "Inserisci i dati del conto e il saldo iniziale alla data di partenza dello spazio."}
            </DialogDescription>
          </DialogHeader>
          <form
            key={editingAccount?.id ?? "new-account"}
            onReset={() => setColorRevision((revision) => revision + 1)}
            className="dialog-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                d = new FormData(form);
              setError("");
              try {
                const name = String(d.get("name"));
                const ok = await send({
                  type: editingAccount
                    ? operational
                      ? "editAccount"
                      : "updateSetupAccount"
                    : operational
                      ? "addAccount"
                      : "createAccount",
                  account: {
                    id: editingAccount?.id ?? crypto.randomUUID(),
                    name,
                    short: name.slice(0, 2).toUpperCase(),
                    color: String(d.get("color")),
                    currency: "EUR",
                    role:
                      operational && editingAccount
                        ? editingAccount.role
                        : (String(d.get("role")) as "operativo"),
                    access: String(d.get("access")) as "immediata",
                    openingDate:
                      editingAccount?.openingDate ??
                      (operational ? personalToday() : state.startDate),
                    openingBalanceCents: parseEuroInput(String(d.get("amount"))),
                  },
                });
                if (ok) {
                  setOpen(false);
                  setEditing(null);
                  form.reset();
                } else setFailed(true);
              } catch (e) {
                setError(e instanceof Error ? e.message : "Dati non validi.");
              }
            }}
          >
            <fieldset className="modal-form-fields" disabled={disabled}>
              <label className="field">
                Nome del conto
                <input
                  className="form-input"
                  name="name"
                  required
                  maxLength={120}
                  defaultValue={editingAccount?.name ?? ""}
                  placeholder="Es. MPS, N26 o altro conto"
                />
              </label>
              <label className="field">
                Saldo iniziale (€)
                <input
                  className="form-input"
                  name="amount"
                  readOnly={operational && Boolean(editingAccount)}
                  inputMode="decimal"
                  required
                  defaultValue={
                    editingAccount ? (editingAccount.openingBalanceCents / 100).toFixed(2) : ""
                  }
                  placeholder="0,00"
                />
              </label>
              <div className="form-two">
                <label className="field">
                  Ruolo
                  <select
                    name="role"
                    className="form-select"
                    defaultValue={editingAccount?.role}
                    disabled={operational && Boolean(editingAccount)}
                  >
                    <option value="operativo">Per le spese</option>
                    <option value="riserva">In riserva</option>
                  </select>
                </label>
                <label className="field">
                  Disponibilità
                  <select
                    name="access"
                    className="form-select"
                    defaultValue={editingAccount?.access}
                  >
                    <option value="immediata">Immediata</option>
                    <option value="differita">Differita</option>
                    <option value="vincolata">Vincolata</option>
                  </select>
                </label>
              </div>
              <AccountColorField
                key={`${editingAccount?.id ?? "new"}-${colorRevision}`}
                initialColor={editingAccount?.color ?? "mps"}
              />
              {(error || failed) && (
                <p className="form-error" role="alert">
                  {error ||
                    saveError ||
                    "Salvataggio non riuscito. Chiudi il modulo per verificare eventuali operazioni in sospeso."}
                </p>
              )}
            </fieldset>
            <div className="modal-form-actions">
              <Button disabled={disabled}>
                {editingAccount ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Plus size={14} aria-hidden="true" />
                )}
                {editingAccount ? "Salva modifiche" : "Salva conto"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Annulla
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
export function FundSetup({ state, send, disabled, saveError }: SetupProps) {
  const operational = state.onboarding === "complete";
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const active = state.funds.filter((f) => !f.archived);
  const edited = active.find((f) => f.id === editing);
  const removed = active.find((f) => f.id === removing);
  const plan = (state.fundContributionRules ?? []).find((r) => r.active && r.fundId === edited?.id);
  const [planRevision, setPlanRevision] = useState(0);
  return (
    <section className="account-page-summary">
      <h2>I tuoi salvadanai</h2>
      <p>I salvadanai indicano a cosa servirà il denaro. Non spostano soldi tra conti.</p>
      {active.length > 0 && <h3 className="mt-5">Salvadanai creati</h3>}
      <ul className="personal-items setup-items">
        {active.map((f) => (
          <li key={f.id}>
            <PiggyBank size={16} aria-hidden="true" className="setup-item-icon" />
            <div className="setup-item-name">
              {f.name}
              <FundContributionLine state={state} fundId={f.id} />
            </div>
            <strong>{euro(persistentFundBalanceCents(state, f.id) / 100, 2)}</strong>
            <div className="setup-account-actions">
              <Button
                variant="ghost"
                size="icon"
                className="setup-icon-action"
                disabled={disabled}
                aria-label={`Modifica salvadanaio ${f.name}`}
                title={`Modifica salvadanaio ${f.name}`}
                onClick={() => {
                  setOpen(true);
                  setFailed(false);
                  setEditing(f.id);
                  setRemoving(null);
                  setError("");
                }}
              >
                <Pencil size={18} aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="setup-icon-action"
                disabled={disabled}
                aria-label={`Rimuovi salvadanaio ${f.name}`}
                title={`Rimuovi salvadanaio ${f.name}`}
                onClick={() => {
                  setRemoving(f.id);
                  setEditing(null);
                  setError("");
                }}
              >
                <Trash2 size={18} aria-hidden="true" />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {removed && (
        <div className="consequence" role="group" aria-label="Conferma rimozione salvadanaio">
          <strong>Rimuovere {removed.name} dalla configurazione?</strong>
          <p>
            Il denaro accantonato tornerà libero nello stesso gruppo di conti. I saldi dei conti non
            cambiano. Un salvadanaio collegato a rate, ricorrenze o movimenti non può essere
            rimosso.
          </p>
          <div className="flex gap-2 mt-3">
            <Button
              variant="destructive"
              disabled={disabled}
              onClick={async () => {
                if (
                  await send({
                    type: operational ? "archiveFund" : "removeSetupFund",
                    fundId: removed.id,
                  })
                )
                  setRemoving(null);
              }}
            >
              <Trash2 size={14} aria-hidden="true" /> Conferma rimozione
            </Button>
            <Button variant="outline" disabled={disabled} onClick={() => setRemoving(null)}>
              <X size={14} aria-hidden="true" /> Annulla
            </Button>
          </div>
        </div>
      )}
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => {
          setEditing(null);
          setRemoving(null);
          setError("");
          setFailed(false);
          setOpen(true);
        }}
      >
        <Plus size={16} /> Aggiungi salvadanaio
      </Button>
      <PersonalFormDialog
        open={open}
        onOpenChange={setOpen}
        title={edited ? `Modifica ${edited.name}` : "Nuovo salvadanaio"}
        disabled={disabled}
        error={
          failed
            ? saveError || "Salvataggio non riuscito. Chiudi il modulo per verificare la richiesta."
            : undefined
        }
      >
        <form
          key={edited?.id ?? "new-fund"}
          onReset={() => setPlanRevision((value) => value + 1)}
          className="dialog-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              d = new FormData(form);
            setError("");
            try {
              const fundId = edited?.id ?? crypto.randomUUID();
              const openingCents = parseEuroInput(String(d.get("opening") || "0"));
              if (openingCents < 0)
                throw new Error("L’importo già accantonato non può essere negativo.");
              const fund = {
                id: fundId,
                name: String(d.get("name")),
                role:
                  operational && edited
                    ? edited.role
                    : (String(d.get("role")) as "operativo" | "riserva"),
                targetCents: parseEuroInput(String(d.get("target") || "0")),
                targetDate: String(d.get("date")) || null,
              };
              const operation: FinanceCommand["operation"] = operational
                ? edited
                  ? { type: "editFund", fund }
                  : {
                      type: "addFund",
                      fund,
                      initialAmountCents: openingCents,
                      contributionPlan: readContributionPlan(d, plan),
                    }
                : edited
                  ? {
                      type: "updateSetupFund",
                      fund,
                      openingAmountCents: openingCents,
                      openingEntryId: crypto.randomUUID(),
                      contributionPlan: readContributionPlan(d, plan),
                    }
                  : {
                      type: "createFund",
                      fund,
                      contributionPlan: readContributionPlan(d, plan),
                      ...(openingCents > 0
                        ? {
                            openingEntry: {
                              id: crypto.randomUUID(),
                              fundId,
                              amountCents: openingCents,
                              date: state.startDate,
                              kind: "opening" as const,
                            },
                          }
                        : {}),
                    };
              if (await send(operation)) {
                form.reset();
                setEditing(null);
                setOpen(false);
              } else setFailed(true);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Dati non validi.");
            }
          }}
        >
          <label className="field">
            Nome del salvadanaio
            <input
              name="name"
              className="form-input"
              required
              maxLength={120}
              defaultValue={edited?.name ?? ""}
            />
          </label>
          <label className="field">
            Importo già accantonato (€)
            <input
              name="opening"
              readOnly={operational && Boolean(edited)}
              defaultValue={
                edited ? (persistentFundBalanceCents(state, edited.id) / 100).toFixed(2) : ""
              }
              className="form-input"
              inputMode="decimal"
              placeholder="0,00"
              aria-describedby="fund-opening-help"
            />
            <span id="fund-opening-help" className="text-sm text-muted-foreground">
              Quanto hai già destinato a questo salvadanaio alla data di partenza. Lascia vuoto se
              parti da zero.
            </span>
          </label>
          {(!operational || !edited) && (
            <>
              <FundContributionFields
                key={`${edited?.id ?? "new"}:${planRevision}`}
                plan={plan}
                minDate={operational ? personalToday() : state.startDate}
              />
              <p className="form-help">
                {operational
                  ? "Il saldo esistente si aggiorna con accantonamenti o rilasci dalla pagina Salvadanai. Un importo destinato al nuovo salvadanaio viene accantonato oggi, senza riscrivere il saldo iniziale."
                  : "Le quote automatiche iniziano dopo la conferma della configurazione. Il saldo iniziale comprende solo quanto hai già accantonato."}
              </p>
            </>
          )}
          {operational && edited && (
            <p className="form-help">
              Questa modifica conserva accantonamenti e quota automatica. Per accantonare, liberare
              denaro o cambiare la quota usa la pagina Salvadanai.
            </p>
          )}
          <div className="form-two">
            <label className="field">
              Obiettivo (€)
              <input
                name="target"
                defaultValue={edited?.targetCents ? (edited.targetCents / 100).toFixed(2) : ""}
                inputMode="decimal"
                className="form-input"
                placeholder="Facoltativo"
              />
            </label>
            <label className="field">
              Entro il (facoltativo)
              <input
                type="date"
                name="date"
                defaultValue={edited?.targetDate ?? ""}
                className="form-input"
                aria-describedby="fund-date-help"
              />
              <span id="fund-date-help" className="text-sm text-muted-foreground">
                Puoi lasciare la data vuota se non hai una scadenza.
              </span>
            </label>
          </div>
          <label className="field">
            Dove si trova il denaro da accantonare?
            <select
              name="role"
              disabled={operational && Boolean(edited)}
              defaultValue={edited?.role ?? "operativo"}
              className="form-select"
              aria-describedby="fund-role-help"
            >
              <option value="operativo">Conti per le spese</option>
              <option value="riserva">Risparmi in riserva</option>
            </select>
          </label>
          <p id="fund-role-help" className="text-sm text-muted-foreground">
            Scegli il gruppo di conti in cui resta il denaro destinato a questo salvadanaio.
            Accantonarlo dai conti per le spese riduce il libero per le spese; dalla riserva riduce
            la riserva libera. Non viene effettuato alcun trasferimento tra conti.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={disabled}>
              {edited ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Plus size={14} aria-hidden="true" />
              )}
              {edited ? "Salva modifiche" : "Crea salvadanaio"}
            </Button>
            {edited && (
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={() => {
                  setEditing(null);
                  setError("");
                }}
              >
                <X size={14} aria-hidden="true" /> Annulla modifica
              </Button>
            )}
          </div>
        </form>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
      </PersonalFormDialog>
    </section>
  );
}
export function CommitmentSetup({
  mode,
  state,
  send,
  disabled,
  saveError,
}: SetupProps & { mode: "liability" | "recurring" }) {
  const operational = state.onboarding === "complete";
  const entryDate = operational ? personalToday() : state.startDate;
  const nextDay = new Date(`${personalToday()}T12:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const tomorrow = nextDay.toISOString().slice(0, 10);
  const protectedRates = new Set(state.movements.map((m) => m.installmentId).filter(Boolean));
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [recurringCard, setRecurringCard] = useState("");
  const [overridePayment, setOverridePayment] = useState(false);
  const edited =
    mode === "liability"
      ? state.liabilities.find((l) => l.id === editing && !l.archived)
      : undefined;
  const paymentInstallment =
    edited?.installments.find((i) => !protectedRates.has(i.id)) ?? edited?.installments[0];
  const removed =
    mode === "liability"
      ? state.liabilities.find((l) => l.id === removing && !l.archived)
      : undefined;
  const editedRecurring =
    mode === "recurring"
      ? state.recurringRules.find((r) => r.id === editing && !r.archived)
      : undefined;
  const removedRecurring =
    mode === "recurring"
      ? state.recurringRules.find((r) => r.id === removing && !r.archived)
      : undefined;
  const recurring = state.recurringRules.filter((r) => !r.archived && (!operational || !r.endedOn));
  const liabilities = state.liabilities.filter((l) => !l.archived);
  const [failed, setFailed] = useState(false);
  const [account, setAccount] = useState(state.accounts.find((a) => !a.archived)?.id ?? ""),
    [error, setError] = useState("");
  const [rows, setRows] = useState<{ id: string; date: string; amount: string }[]>([
    { id: crypto.randomUUID(), date: entryDate, amount: "" },
  ]);
  const [equalInstallments, setEqualInstallments] = useState(false);
  const [equalCount, setEqualCount] = useState("1");
  const [equalAmount, setEqualAmount] = useState("");
  const [equalFirstDate, setEqualFirstDate] = useState(entryDate);
  let equalPlan: { dates: string[]; amountCents: number; totalCents: number } | null = null;
  try {
    const dates = monthlyInstallmentDates(equalFirstDate, Number(equalCount));
    const amountCents = parseEuroInput(equalAmount);
    const total = BigInt(amountCents) * BigInt(dates.length);
    if (
      amountCents > 0 &&
      total <= BigInt(Number.MAX_SAFE_INTEGER) &&
      equalFirstDate >= state.startDate
    )
      equalPlan = { dates, amountCents, totalCents: Number(total) };
  } catch {
    /* The form explains incomplete values when submitted. */
  }
  const selected = state.accounts.find((a) => a.id === account && !a.archived);
  const debt = mode === "liability";
  return (
    <section className="account-page-summary">
      <h2>{debt ? "Rate ancora da pagare" : "Spese ricorrenti"}</h2>
      <p>
        {debt
          ? "Registra ogni finanziamento con le sue rate residue. Non aggiungerle anche alle ricorrenze."
          : "Inserisci le spese che si ripetono ogni mese o ogni anno, come affitto e abbonamenti. Per quelle in scadenza nei prossimi 30 giorni, Quadra tiene da parte l’importo non già coperto dai salvadanai: il libero per le spese ne tiene già conto."}
      </p>
      {(debt ? liabilities : recurring).length > 0 && (
        <h3 className="mt-5">{debt ? "Finanziamenti inseriti" : "Ricorrenze inserite"}</h3>
      )}
      <ul className="personal-items setup-items">
        {(debt ? liabilities : recurring).map((item) => (
          <li key={item.id}>
            {debt ? (
              <CreditCard className="setup-item-icon" size={18} aria-hidden="true" />
            ) : (
              <Repeat2 className="setup-item-icon" size={18} aria-hidden="true" />
            )}
            <span className="setup-item-name">
              {item.description}
              {"firstDate" in item && (
                <span className="form-help block">
                  {item.frequency === "yearly"
                    ? `Ogni anno il ${new Date(`${item.firstDate}T12:00:00Z`).toLocaleDateString("it-IT", { day: "numeric", month: "long", timeZone: "UTC" })}`
                    : `Il ${Number(item.firstDate.slice(8, 10))} di ogni mese`}
                  {item.cardId &&
                    ` · ${state.creditCards.find((c) => c.id === item.cardId)?.name ?? "Carta"}`}
                </span>
              )}
            </span>
            <strong>
              {"installments" in item
                ? `${item.installments.length} rate`
                : euro(item.amountCents / 100, 2)}
            </strong>
            {"firstDate" in item && (
              <div className="setup-account-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  className="setup-icon-action"
                  disabled={disabled}
                  aria-label={`Modifica ricorrenza ${item.description}`}
                  title={`Modifica ricorrenza ${item.description}`}
                  onClick={() => {
                    setEditing(item.id);
                    setRemoving(null);
                    setAccount(item.accountId);
                    setRecurringCard(item.cardId ?? "");
                    setError("");
                    setFailed(false);
                    setOpen(true);
                  }}
                >
                  <Pencil size={18} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="setup-icon-action"
                  disabled={disabled}
                  aria-label={`${operational ? "Interrompi" : "Elimina"} ricorrenza ${item.description}`}
                  title={`${operational ? "Interrompi" : "Elimina"} ricorrenza ${item.description}`}
                  onClick={() => {
                    setRemoving(item.id);
                    setError("");
                    setFailed(false);
                  }}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </Button>
              </div>
            )}
            {"installments" in item && (
              <div className="setup-account-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  className="setup-icon-action"
                  disabled={disabled}
                  aria-label={`Modifica finanziamento ${item.description}`}
                  title={`Modifica finanziamento ${item.description}`}
                  onClick={() => {
                    setEditing(item.id);
                    setRemoving(null);
                    setError("");
                    setFailed(false);
                    setOverridePayment(false);
                    setAccount(
                      (item.installments.find((i) => !protectedRates.has(i.id)) ??
                        item.installments[0])!.accountId,
                    );
                    setRows(
                      item.installments.map((i) => ({
                        id: i.id,
                        date: i.dueDate,
                        amount: (i.amountCents / 100).toFixed(2),
                      })),
                    );
                    const future = operational
                      ? item.installments.filter((i) => !protectedRates.has(i.id))
                      : item.installments;
                    const first = future[0];
                    const dates =
                      first && future.length <= 1200
                        ? monthlyInstallmentDates(first.dueDate, future.length)
                        : [];
                    setEqualInstallments(
                      Boolean(first) &&
                        (!operational || first!.dueDate >= entryDate) &&
                        future.every(
                          (i, index) =>
                            i.amountCents === first!.amountCents &&
                            i.dueDate === dates[index] &&
                            i.accountId === first!.accountId &&
                            i.fundId === first!.fundId,
                        ),
                    );
                    setEqualCount(String(future.length || 1));
                    setEqualAmount(first ? (first.amountCents / 100).toFixed(2) : "");
                    setEqualFirstDate(first?.dueDate ?? entryDate);
                    setOpen(true);
                  }}
                >
                  <Pencil size={18} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="setup-icon-action"
                  disabled={disabled}
                  aria-label={`Elimina finanziamento ${item.description}`}
                  title={`Elimina finanziamento ${item.description}`}
                  onClick={() => {
                    setRemoving(item.id);
                    setError("");
                    setFailed(false);
                  }}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {operational && mode === "recurring" && state.recurringRules.some((r) => r.endedOn) && (
        <details>
          <summary>Storico dei piani precedenti</summary>
          <ul className="personal-items">
            {state.recurringRules
              .filter((r) => r.endedOn)
              .map((r) => (
                <li key={r.id}>
                  <span>
                    {r.description} · {r.frequency === "yearly" ? "Annuale" : "Mensile"} · fino al{" "}
                    {r.endedOn}
                  </span>
                  <strong>{euro(r.amountCents / 100, 2)}</strong>
                </li>
              ))}
          </ul>
        </details>
      )}
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => {
          setEditing(null);
          setRecurringCard("");
          setOverridePayment(false);
          setRows([{ id: crypto.randomUUID(), date: entryDate, amount: "" }]);
          setEqualInstallments(false);
          setEqualCount("1");
          setEqualAmount("");
          setEqualFirstDate(entryDate);
          setError("");
          setFailed(false);
          setOpen(true);
        }}
      >
        <Plus size={16} /> {debt ? "Aggiungi finanziamento" : "Aggiungi ricorrenza"}
      </Button>
      <PersonalFormDialog
        open={open}
        onOpenChange={setOpen}
        title={
          debt
            ? edited
              ? `Modifica ${edited.description}`
              : "Nuovo finanziamento"
            : editedRecurring
              ? `Modifica ${editedRecurring.description}`
              : "Nuova ricorrenza"
        }
        disabled={disabled}
        error={
          failed
            ? saveError || "Salvataggio non riuscito. Chiudi il modulo per verificare la richiesta."
            : undefined
        }
      >
        <form
          key={edited?.id ?? editedRecurring?.id ?? "new-commitment"}
          className="dialog-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              d = new FormData(form);
            setError("");
            try {
              const amountCents = debt ? 0 : parseEuroInput(String(d.get("amount"))),
                description = String(d.get("description")),
                fundId = String(d.get("fund")) || null,
                date = String(d.get("date"));
              let op: FinanceCommand["operation"];
              if (debt) {
                if (equalInstallments && !equalPlan)
                  throw new Error(
                    "Controlla numero di rate (da 1 a 1200), importo positivo e prima scadenza dalla data di partenza.",
                  );
                const fixedRows = operational
                  ? rows.filter((row) => protectedRates.has(row.id))
                  : [];
                const futureRows = operational
                  ? rows.filter((row) => !protectedRates.has(row.id))
                  : rows;
                const sourceRows =
                  equalInstallments && equalPlan
                    ? [
                        ...fixedRows,
                        ...equalPlan.dates.map((date, index) => ({
                          id: futureRows[index]?.id ?? crypto.randomUUID(),
                          date,
                          amount: equalAmount,
                        })),
                      ]
                    : rows;
                const installments = sourceRows.map((row) => {
                  const original =
                    protectedRates.has(row.id) || (!overridePayment && !equalInstallments)
                      ? edited?.installments.find((i) => i.id === row.id)
                      : undefined;
                  return {
                    id: row.id,
                    dueDate: row.date,
                    amountCents: parseEuroInput(row.amount),
                    accountId: original?.accountId ?? account,
                    fundId: original ? original.fundId : fundId,
                  };
                });
                op = {
                  type: edited
                    ? operational
                      ? "editLiability"
                      : "updateSetupLiability"
                    : operational
                      ? "addLiability"
                      : "createLiability",
                  liability: {
                    id: edited?.id ?? crypto.randomUUID(),
                    provider: String(d.get("provider")),
                    description,
                    installments,
                  },
                };
              } else {
                const rule = {
                  id: operational
                    ? crypto.randomUUID()
                    : (editedRecurring?.id ?? crypto.randomUUID()),
                  description,
                  amountCents,
                  accountId: account,
                  cardId: recurringCard || null,
                  fundId,
                  firstDate: date,
                  frequency: String(d.get("frequency")) as "monthly" | "yearly",
                };
                op =
                  operational && editedRecurring
                    ? { type: "reviseRecurring", previousId: editedRecurring.id, rule }
                    : {
                        type: operational
                          ? "addRecurring"
                          : editedRecurring
                            ? "updateSetupRecurring"
                            : "createRecurring",
                        rule,
                      };
              }
              if (await send(op)) {
                form.reset();
                setRows([{ id: crypto.randomUUID(), date: entryDate, amount: "" }]);
                setEqualInstallments(false);
                setEqualCount("1");
                setEqualAmount("");
                setEqualFirstDate(entryDate);
                setOpen(false);
              } else setFailed(true);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Dati non validi.");
            }
          }}
        >
          {debt && (
            <label className="field">
              Finanziatore
              <input
                name="provider"
                className="form-input"
                required
                placeholder="Es. Klarna"
                defaultValue={edited?.provider ?? ""}
              />
            </label>
          )}
          <label className="field">
            Descrizione
            <input
              name="description"
              className="form-input"
              required
              maxLength={200}
              defaultValue={edited?.description ?? editedRecurring?.description ?? ""}
            />
          </label>
          {debt ? (
            <label className="field">
              Conto di pagamento
              <select
                className="form-select"
                value={account}
                onChange={(e) => {
                  setAccount(e.target.value);
                  setOverridePayment(true);
                }}
              >
                {state.accounts
                  .filter((a) => !a.archived)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <label className="field">
              Metodo di pagamento
              <select
                className="form-select"
                value={recurringCard ? `card:${recurringCard}` : `account:${account}`}
                required
                onChange={(event) => {
                  const value = event.target.value;
                  if (value.startsWith("card:")) {
                    const id = value.slice(5);
                    const card = state.creditCards.find((c) => c.id === id);
                    setRecurringCard(id);
                    if (card) setAccount(card.accountId);
                  } else {
                    setRecurringCard("");
                    setAccount(value.slice(8));
                  }
                }}
              >
                <optgroup label="Conti">
                  {state.accounts
                    .filter((a) => !a.archived)
                    .map((a) => (
                      <option key={a.id} value={`account:${a.id}`}>
                        {a.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Carte di credito">
                  {state.creditCards
                    .filter((c) => c.active || c.id === recurringCard)
                    .map((c) => (
                      <option key={c.id} value={`card:${c.id}`} disabled={!c.active}>
                        {c.name}
                        {!c.active ? " · Disattivata" : ""}
                      </option>
                    ))}
                </optgroup>
              </select>
              {recurringCard && (
                <span className="form-help">
                  La ricorrenza si registra come acquisto sulla carta. L’addebito sul conto seguirà
                  il calendario dell’estratto conto, senza una seconda spesa.
                </span>
              )}
            </label>
          )}
          <label className="field">
            Salvadanaio di copertura
            <select
              name="fund"
              className="form-select"
              key={account}
              defaultValue={
                editedRecurring?.accountId === account
                  ? (editedRecurring.fundId ?? "")
                  : paymentInstallment?.accountId === account
                    ? (paymentInstallment.fundId ?? "")
                    : ""
              }
              onChange={() => setOverridePayment(true)}
            >
              <option value="">Senza salvadanaio</option>
              {state.funds
                .filter((f) => !f.archived)
                .filter((f) => selected && fundSupportsGroup(state, f.id, selected.role))
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
          </label>
          {debt ? (
            <div className="field">
              <h3>Rate residue</h3>
              {operational && edited?.installments.some((i) => protectedRates.has(i.id)) && (
                <p className="form-help">
                  Le rate collegate a pagamenti registrati sono di sola lettura. Puoi correggere le
                  altre rate future o aggiungerne di nuove; i movimenti precedenti restano
                  invariati.
                </p>
              )}
              {edited &&
                edited.installments.some(
                  (i) =>
                    i.accountId !== edited.installments[0]!.accountId ||
                    i.fundId !== edited.installments[0]!.fundId,
                ) && (
                  <p className="form-help">
                    Le rate usano conti o salvadanai diversi. Manteniamo i collegamenti originali;
                    cambiando conto, salvadanaio o scegliendo rate tutte uguali, la selezione si
                    applica alle rate future; quelle con storico mantengono i propri collegamenti.
                  </p>
                )}
              {operational &&
                equalInstallments &&
                edited?.installments.some((i) => protectedRates.has(i.id)) && (
                  <details>
                    <summary>Rate con pagamenti registrati</summary>
                    <ul className="personal-items">
                      {edited.installments
                        .filter((i) => protectedRates.has(i.id))
                        .map((i) => (
                          <li key={i.id}>
                            <span>{i.dueDate} · Storico protetto</span>
                            <strong>{euro(i.amountCents / 100, 2)}</strong>
                          </li>
                        ))}
                    </ul>
                  </details>
                )}
              <label className="installment-mode">
                <input
                  type="checkbox"
                  checked={equalInstallments}
                  onChange={(event) => {
                    setEqualInstallments(event.target.checked);
                    setError("");
                  }}
                />
                Rate tutte uguali
              </label>
              {equalInstallments ? (
                <>
                  <p className="form-help">
                    Inserisci solo le rate ancora da pagare. Le scadenze saranno mensili: nei mesi
                    più corti usiamo l’ultimo giorno disponibile, poi torniamo al giorno originario.
                  </p>
                  <div className="form-two">
                    <label className="field">
                      Numero di rate residue
                      <input
                        type="number"
                        className="form-input"
                        required
                        min={1}
                        max={1200}
                        step={1}
                        value={equalCount}
                        onChange={(event) => setEqualCount(event.target.value)}
                      />
                    </label>
                    <label className="field">
                      Importo di ogni rata (€)
                      <input
                        className="form-input"
                        inputMode="decimal"
                        required
                        value={equalAmount}
                        onChange={(event) => setEqualAmount(event.target.value)}
                      />
                    </label>
                  </div>
                  <label className="field">
                    Prima rata da pagare
                    <input
                      type="date"
                      className="form-input"
                      required
                      min={entryDate}
                      value={equalFirstDate}
                      onChange={(event) => setEqualFirstDate(event.target.value)}
                    />
                  </label>
                  {equalPlan && (
                    <div className="consequence" role="status">
                      <strong>
                        {equalPlan.dates.length} rate mensili da{" "}
                        {euro(equalPlan.amountCents / 100, 2)}
                      </strong>
                      <p>Totale ancora da pagare: {euro(equalPlan.totalCents / 100, 2)}.</p>
                      <p>
                        Prima rata:{" "}
                        {new Intl.DateTimeFormat("it-IT", { timeZone: "UTC" }).format(
                          new Date(`${equalPlan.dates[0]}T12:00:00Z`),
                        )}{" "}
                        · Ultima rata:{" "}
                        {new Intl.DateTimeFormat("it-IT", { timeZone: "UTC" }).format(
                          new Date(`${equalPlan.dates.at(-1)}T12:00:00Z`),
                        )}
                        .
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {rows.map((row, i) => (
                    <div key={row.id} className="installment-input-row">
                      <label className="field">
                        Data rata {i + 1}
                        <input
                          className="form-input"
                          type="date"
                          required
                          value={row.date}
                          readOnly={operational && protectedRates.has(row.id)}
                          onChange={(e) =>
                            setRows((all) =>
                              all.map((r) =>
                                r.id === row.id ? { ...r, date: e.target.value } : r,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="field">
                        Importo rata {i + 1} (€)
                        <input
                          className="form-input"
                          inputMode="decimal"
                          required
                          value={row.amount}
                          readOnly={operational && protectedRates.has(row.id)}
                          onChange={(e) =>
                            setRows((all) =>
                              all.map((r) =>
                                r.id === row.id ? { ...r, amount: e.target.value } : r,
                              ),
                            )
                          }
                        />
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={
                          disabled ||
                          rows.length === 1 ||
                          (operational && protectedRates.has(row.id))
                        }
                        aria-label={`Rimuovi rata ${i + 1}`}
                        onClick={() => setRows((all) => all.filter((r) => r.id !== row.id))}
                      >
                        Rimuovi
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={disabled}
                    onClick={() =>
                      setRows((all) => [
                        ...all,
                        { id: crypto.randomUUID(), date: entryDate, amount: "" },
                      ])
                    }
                  >
                    <Plus size={14} aria-hidden="true" /> Aggiungi rata
                  </Button>
                </>
              )}
            </div>
          ) : (
            <>
              {operational && editedRecurring && (
                <p className="form-help">
                  La modifica crea una nuova versione da domani o da una scadenza successiva. Le
                  scadenze fino a oggi e i pagamenti registrati restano nel piano precedente.
                </p>
              )}
              <label className="field">
                Frequenza
                <select
                  name="frequency"
                  className="form-select"
                  defaultValue={editedRecurring?.frequency ?? "monthly"}
                >
                  <option value="monthly">Mensile</option>
                  <option value="yearly">Annuale</option>
                </select>
              </label>
              <div className="form-two">
                <label className="field">
                  Importo per scadenza (€)
                  <input
                    name="amount"
                    className="form-input"
                    required
                    inputMode="decimal"
                    defaultValue={
                      editedRecurring ? (editedRecurring.amountCents / 100).toFixed(2) : ""
                    }
                  />
                </label>
                <label className="field">
                  Prima scadenza
                  <input
                    name="date"
                    type="date"
                    className="form-input"
                    required
                    min={
                      operational ? (editedRecurring ? tomorrow : personalToday()) : state.startDate
                    }
                    defaultValue={
                      editedRecurring && (!operational || editedRecurring.firstDate >= tomorrow)
                        ? editedRecurring.firstDate
                        : ""
                    }
                  />
                </label>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <Button disabled={disabled || !account}>
            {debt
              ? edited
                ? "Salva modifiche"
                : "Salva finanziamento"
              : editedRecurring
                ? "Salva modifiche"
                : "Salva ricorrenza"}
          </Button>
        </form>
      </PersonalFormDialog>
      <PersonalFormDialog
        open={Boolean(removed)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Elimina finanziamento"
        description="Conferma per togliere il finanziamento dalla configurazione, oppure chiudi per mantenerlo."
        disabled={disabled}
        error={
          failed
            ? saveError ||
              "Eliminazione non riuscita. Chiudi il modulo per verificare la richiesta."
            : undefined
        }
      >
        {removed && (
          <div className="dialog-form">
            <p>
              Eliminare <strong>{removed.description}</strong> e le sue{" "}
              {removed.installments.length} rate dalla configurazione?
            </p>
            <p className="form-help">
              Il debito viene tolto dagli impegni. I saldi dei conti restano invariati. Questa
              operazione non estingue il finanziamento presso il finanziatore.
            </p>
            <Button
              variant="destructive"
              disabled={disabled}
              onClick={async () => {
                setFailed(false);
                if (
                  await send({
                    type: operational ? "archiveLiability" : "removeSetupLiability",
                    liabilityId: removed.id,
                  })
                )
                  setRemoving(null);
                else setFailed(true);
              }}
            >
              <Trash2 size={16} aria-hidden="true" /> Conferma eliminazione
            </Button>
          </div>
        )}
      </PersonalFormDialog>
      <PersonalFormDialog
        open={Boolean(removedRecurring)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={operational ? "Interrompi ricorrenza" : "Elimina ricorrenza"}
        description="Conferma per togliere la ricorrenza dalla configurazione, oppure chiudi per mantenerla."
        disabled={disabled}
        error={
          failed
            ? saveError ||
              "Eliminazione non riuscita. Chiudi il modulo per verificare la richiesta."
            : undefined
        }
      >
        {removedRecurring && (
          <div className="dialog-form">
            <p>
              {operational ? "Interrompere" : "Eliminare"}{" "}
              <strong>{removedRecurring.description}</strong>{" "}
              {operational ? "dopo oggi?" : "dalle ricorrenze?"}
            </p>
            <p className="form-help">
              Le scadenze future verranno interrotte. Dopo la configurazione quelle fino a oggi e i
              pagamenti registrati restano conservati. I saldi dei conti restano invariati. Questa
              operazione non disdice l’abbonamento o l’addebito presso il fornitore.
            </p>
            <Button
              variant="destructive"
              disabled={disabled}
              onClick={async () => {
                setFailed(false);
                if (
                  await send({
                    type: operational ? "stopRecurring" : "removeSetupRecurring",
                    recurringId: removedRecurring.id,
                  })
                )
                  setRemoving(null);
                else setFailed(true);
              }}
            >
              <Trash2 size={16} aria-hidden="true" />{" "}
              {operational ? "Conferma interruzione" : "Conferma eliminazione"}
            </Button>
          </div>
        )}
      </PersonalFormDialog>
    </section>
  );
}

export function ManagementPanel(props: SetupProps) {
  const [section, setSection] = useState("accounts");
  return (
    <section aria-label="Gestione conti e impegni">
      <p className="form-help">
        Modifica i dati e gli impegni futuri. I saldi iniziali e i pagamenti registrati rimangono
        protetti. Per correggere i saldi usa Verifica saldi; per cambiare l’accantonamento usa
        Salvadanai.
      </p>
      <nav className="setup-steps" aria-label="Sezioni gestione">
        {[
          ["accounts", "Conti"],
          ["funds", "Salvadanai"],
          ["liability", "Rate"],
          ["recurring", "Ricorrenze"],
        ].map(([id, label]) => (
          <Button
            key={id}
            variant={section === id ? "default" : "outline"}
            onClick={() => setSection(id!)}
          >
            {label}
          </Button>
        ))}
      </nav>
      {section === "accounts" ? (
        <AccountSetup {...props} />
      ) : section === "funds" ? (
        <FundSetup {...props} />
      ) : (
        <CommitmentSetup key={section} {...props} mode={section as "liability" | "recurring"} />
      )}
    </section>
  );
}
