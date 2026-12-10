import { PersonalFormDialog } from "./form-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useFundAccrual } from "./use-fund-accrual";
import { FundContributionFields, FundContributionLine } from "./fund-contributions";
import { readContributionPlan } from "./contribution-plan";
import { PaymentSettings, CreditCardSummary, LiabilitySummary } from "./payment-tools";
import { AccountIcon } from "./account-icon";
import { AccountColorField } from "./account-color";
import { accountColorStyle } from "./account-color-style";
import { PersonalOperations } from "./operations";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  LogOut,
  RefreshCw,
  Pencil,
  Trash2,
  Plus,
  Check,
  X,
  PiggyBank,
  CreditCard,
  Repeat2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "../finance/shared";
import {
  applyFinanceCommand,
  persistentAvailability,
  persistentLiquidityCents,
  monthlyInstallmentDates,
  accountBalanceCents,
  persistentFundBalanceCents,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
import { euro } from "../finance/model";
import {
  configurePersonal,
  personalAuth,
  loadPersonal,
  createPersonal,
  savePersonal,
  personalToday,
  PersonalApiError,
  parseEuroInput,
} from "./client";
import { commandQueue } from "./command-queue";
type User = { userId: string; username: string };
export function PersonalSpace() {
  const [user, setUser] = useState<User | null>(null),
    [checking, setChecking] = useState(true),
    [configured, setConfigured] = useState(false);
  useEffect(() => {
    let active = true;
    const ready = configurePersonal();
    setConfigured(ready);
    if (!ready) {
      setChecking(false);
      return;
    }
    personalAuth
      .getCurrentUser()
      .then((u) => {
        if (active) setUser(u);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <div className="personal-layout">
      <header className="personal-header">
        <Brand />
      </header>
      <main className="personal-main">
        {checking ? (
          <p role="status">Verifica della sessione…</p>
        ) : !configured ? (
          <div className="account-page-summary">
            <h1>Collegamento non disponibile</h1>
            <p>
              Questo ambiente non è ancora collegato al backend di Quadra. Configura il collegamento
              per accedere al tuo spazio.
            </p>
          </div>
        ) : user ? (
          <Workspace
            key={user.userId}
            user={user}
            onExit={async () => {
              await personalAuth.signOut();
              setUser(null);
            }}
          />
        ) : (
          <Login onSuccess={async () => setUser(await personalAuth.getCurrentUser())} />
        )}
      </main>
    </div>
  );
}
function Login({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [step, setStep] = useState("login"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (step === "reset") {
        await personalAuth.confirmResetPassword({
          username: email,
          newPassword: password,
          confirmationCode: code,
        });
        setPassword("");
        setCode("");
        setStep("login");
        return;
      }
      const result =
        step === "login"
          ? await personalAuth.signIn({ username: email, password })
          : await personalAuth.confirmSignIn({
              challengeResponse: step === "newPassword" ? password : code,
            });
      setPassword("");
      setCode("");
      if (result.isSignedIn) {
        await onSuccess();
        return;
      }
      const next = result.nextStep.signInStep;
      if (next === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") setStep("newPassword");
      else if (
        [
          "CONFIRM_SIGN_IN_WITH_TOTP_CODE",
          "CONFIRM_SIGN_IN_WITH_SMS_CODE",
          "CONFIRM_SIGN_IN_WITH_EMAIL_CODE",
        ].includes(next)
      )
        setStep("code");
      else if (next === "RESET_PASSWORD") {
        await personalAuth.resetPassword({ username: email });
        setStep("reset");
      } else
        throw new Error(
          "Questo metodo di accesso non è ancora supportato. Contatta chi gestisce il tuo invito.",
        );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Accesso non riuscito.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="personal-login account-page-summary">
      <span className="eyebrow">Il tuo spazio personale</span>
      <h1>
        {step === "newPassword"
          ? "Scegli la tua password"
          : step === "reset"
            ? "Reimposta la password"
            : step === "code"
              ? "Conferma l’accesso"
              : "Accedi a Quadra"}
      </h1>
      <p>Accedi per ritrovare i dati salvati nel tuo spazio personale.</p>
      <form className="dialog-form" onSubmit={submit}>
        <label className="field">
          Email
          <input
            className="form-input"
            type="email"
            autoComplete="username"
            required
            value={email}
            disabled={busy || step !== "login"}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {step !== "code" && (
          <label className="field">
            {step === "newPassword" || step === "reset" ? "Nuova password" : "Password"}
            <input
              className="form-input"
              type="password"
              autoComplete={step === "login" ? "current-password" : "new-password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
          </label>
        )}
        {(step === "code" || step === "reset") && (
          <label className="field">
            Codice di verifica
            <input
              className="form-input"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={busy}
            />
          </label>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Attendi…" : step === "login" ? "Accedi" : "Conferma"}
        </Button>
        {step === "login" ? (
          <Button
            type="button"
            variant="ghost"
            disabled={busy || !email}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await personalAuth.resetPassword({ username: email });
                setPassword("");
                setStep("reset");
              } catch {
                setError(
                  "Non è stato possibile avviare il recupero. Controlla l’email o il tuo invito.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Password dimenticata?
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setStep("login");
              setPassword("");
              setCode("");
            }}
          >
            Torna all’accesso
          </Button>
        )}
      </form>
      <p className="form-help">
        Accesso su invito. Al primo ingresso usa la password temporanea ricevuta via email.
      </p>
    </section>
  );
}
function Workspace({ user, onExit }: { user: User; onExit: () => Promise<void> }) {
  const [state, setState] = useState<PersistentWorkspace | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [missing, setMissing] = useState(false),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState<FinanceCommand | null>(null),
    [startDate, setStartDate] = useState(personalToday()),
    [step, setStep] = useState(0);
  const lock = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const queue = commandQueue(user.userId);
    try {
      setPending(queue.read());
    } catch {
      setError(
        "Impossibile leggere l’operazione in sospeso. Non procedere con nuove registrazioni in questa scheda.",
      );
      lock.current = true;
    }
    loadPersonal(user.userId)
      .then((s) => {
        if (mounted.current) setState(s);
      })
      .catch((e) => {
        if (mounted.current) {
          if (e.message === "Spazio personale non trovato") setMissing(true);
          else setError(e.message);
        }
      })
      .finally(() => {
        if (mounted.current) setLoading(false);
      });
    return () => {
      mounted.current = false;
    };
  }, [user.userId]);
  const refresh = useCallback(async () => {
    if (lock.current) return;
    lock.current = true;
    setError("");
    setBusy(true);
    try {
      const next = await loadPersonal(user.userId);
      if (mounted.current) setState(next);
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Caricamento non riuscito.");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [user.userId]);
  const execute = useCallback(
    async (command: FinanceCommand) => {
      if (lock.current) return false;
      lock.current = true;
      setBusy(true);
      setError("");
      try {
        commandQueue(user.userId).write(command);
        setPending(command);
        const next = await savePersonal(user.userId, command);
        commandQueue(user.userId).clear();
        if (mounted.current) {
          setState(next);
          setPending(null);
        }
        return true;
      } catch (e) {
        if (e instanceof PersonalApiError && !e.uncertain) {
          commandQueue(user.userId).clear();
          if (mounted.current) setPending(null);
        }
        if (mounted.current) setError(e instanceof Error ? e.message : "Salvataggio non riuscito.");
        return false;
      } finally {
        lock.current = false;
        if (mounted.current) setBusy(false);
      }
    },
    [user.userId],
  );
  useFundAccrual({ state, loading, busy, pending, lock, owner: user.userId, execute, refresh });
  async function send(operation: FinanceCommand["operation"]) {
    if (!state || pending || lock.current) return false;
    const command = {
      id: crypto.randomUUID(),
      workspaceId: state.id,
      expectedVersion: state.version,
      operation,
    };
    try {
      applyFinanceCommand(state, command, user.userId, personalToday());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dati non validi.");
      return false;
    }
    return execute(command);
  }
  return (
    <>
      <div className="personal-toolbar">
        <span className="small-tag">Spazio personale</span>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={busy || Boolean(pending)}
            onClick={refresh}
            title="Rilegge i dati salvati nel cloud. Non salva i campi ancora da confermare."
          >
            <RefreshCw size={14} />
            Ricarica dati
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              void onExit().catch(() => setError("Non è stato possibile uscire. Riprova."));
            }}
          >
            <LogOut size={14} />
            Esci
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="form-error mb-4">
          {error}
        </p>
      )}
      {pending && (
        <div className="consequence mb-4">
          <strong>Operazione da confermare</strong>
          <p>
            Per evitare duplicati, verifica l’esito riprovando la stessa richiesta prima di inserire
            altri dati.
          </p>
          <Button disabled={busy} onClick={() => execute(pending)}>
            Verifica e riprova
          </Button>
        </div>
      )}
      {loading ? (
        <p role="status">Caricamento del tuo spazio…</p>
      ) : missing && !state ? (
        <section className="account-page-summary">
          <h1>Partiamo da oggi</h1>
          <p>
            Scegli una data di partenza e inserisci i saldi dei tuoi conti a quella data. Non serve
            ricostruire lo storico precedente.
          </p>
          <form
            className="dialog-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (lock.current) return;
              lock.current = true;
              setBusy(true);
              setError("");
              try {
                const s = await createPersonal(user.userId, startDate);
                if (mounted.current) {
                  setState(s);
                  setMissing(false);
                }
              } catch (e) {
                if (mounted.current)
                  setError(e instanceof Error ? e.message : "Creazione non riuscita.");
              } finally {
                lock.current = false;
                if (mounted.current) setBusy(false);
              }
            }}
          >
            <label className="field">
              Data di partenza
              <input
                className="form-input"
                type="date"
                required
                max={personalToday()}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>
            <Button disabled={busy || Boolean(pending)}>Crea il mio spazio</Button>
          </form>
        </section>
      ) : state ? (
        state.onboarding === "draft" ? (
          <Setup
            state={state}
            saveError={error}
            step={step}
            onStep={setStep}
            send={send}
            disabled={busy || Boolean(pending)}
          />
        ) : (
          <PersonalOperations
            state={state}
            send={send}
            disabled={busy || Boolean(pending)}
            saveError={error}
            summary={<PersonalSummary state={state} />}
          />
        )
      ) : (
        <Button onClick={refresh} disabled={busy}>
          Riprova il caricamento
        </Button>
      )}
    </>
  );
}
function SetupStartDate({ state, send, disabled, saveError }: SetupProps) {
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(state.startDate);
  const formatted = new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${state.startDate}T12:00:00Z`));
  return (
    <section className="setup-start-date" aria-labelledby="setup-start-title">
      <div className="personal-toolbar">
        <div>
          <span className="eyebrow">Il punto di partenza</span>
          <h2 id="setup-start-title">Situazione al {formatted}</h2>
        </div>
        {!editing && (
          <Button variant="outline" size="sm" disabled={disabled} onClick={() => setEditing(true)}>
            Modifica data
          </Button>
        )}
      </div>
      <p>I saldi iniziali dei conti e le somme già nei salvadanai si riferiscono a questa data.</p>
      <PersonalFormDialog
        open={editing}
        onOpenChange={(open) => {
          setEditing(open);
          if (!open) setDate(state.startDate);
        }}
        title="Modifica data di partenza"
        disabled={disabled}
        error={saveError}
      >
        {editing && (
          <form
            className="dialog-form mt-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await send({ type: "updateSetupStartDate", startDate: date })) setEditing(false);
            }}
          >
            <label className="field">
              Data di partenza
              <input
                type="date"
                className="form-input"
                required
                max={personalToday()}
                value={date}
                disabled={disabled}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <p className="form-help">
              Gli importi restano invariati: verifica che corrispondano alla nuova data. Le scadenze
              di rate e ricorrenze non vengono spostate e non possono precederla. Salva prima
              eventuali altri moduli compilati: il cambio data li riapre vuoti.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={disabled || date === state.startDate}>Salva data</Button>
              <Button
                type="button"
                variant="ghost"
                disabled={disabled}
                onClick={() => {
                  setDate(state.startDate);
                  setEditing(false);
                }}
              >
                <X size={14} aria-hidden="true" /> Annulla
              </Button>
            </div>
          </form>
        )}
      </PersonalFormDialog>
    </section>
  );
}
const steps = ["Conti", "Salvadanai", "Rate", "Ricorrenze", "Riepilogo"];
function Setup({
  state,
  step,
  onStep,
  send,
  disabled,
  saveError,
}: {
  state: PersistentWorkspace;
  step: number;
  onStep: (n: number) => void;
  send: (op: FinanceCommand["operation"]) => Promise<boolean>;
  disabled: boolean;
  saveError?: string | undefined;
}) {
  return (
    <>
      <h1>Configura il tuo spazio</h1>
      <SetupStartDate
        key={state.startDate}
        state={state}
        send={send}
        disabled={disabled}
        saveError={saveError}
      />
      <p className="text-sm text-muted-foreground mb-5">
        Salva ogni voce con il pulsante del modulo. Puoi interrompere e riprendere dai dati già
        salvati.
      </p>
      <nav className="setup-steps" aria-label="Configurazione iniziale">
        {steps.map((name, i) => (
          <Button
            key={name}
            variant={i === step ? "default" : "outline"}
            size="sm"
            disabled={disabled}
            aria-current={i === step ? "step" : undefined}
            onClick={() => onStep(i)}
          >
            {i + 1}. {name}
          </Button>
        ))}
      </nav>
      <fieldset disabled={disabled} className="setup-editor" aria-label="Dati configurazione">
        {step === 0 ? (
          <>
            <AccountSetup
              key={state.startDate}
              state={state}
              send={send}
              disabled={disabled}
              saveError={saveError}
            />
            <PaymentSettings state={state} send={send} disabled={disabled} saveError={saveError} />
          </>
        ) : step === 1 ? (
          <FundSetup
            key={state.startDate}
            state={state}
            send={send}
            disabled={disabled}
            saveError={saveError}
          />
        ) : step === 2 ? (
          <CommitmentSetup
            saveError={saveError}
            key={`liability-${state.startDate}`}
            mode="liability"
            state={state}
            send={send}
            disabled={disabled}
          />
        ) : step === 3 ? (
          <CommitmentSetup
            saveError={saveError}
            key={`recurring-${state.startDate}`}
            mode="recurring"
            state={state}
            send={send}
            disabled={disabled}
          />
        ) : (
          <>
            <PersonalSummary state={state} />
            <p className="form-help my-4">
              I saldi iniziali non sono entrate. Salvadanai e impegni sono già considerati nel
              libero. Controlla il riepilogo prima di terminare.
            </p>
            <Button
              disabled={disabled || !state.accounts.some((a) => !a.archived)}
              onClick={() => send({ type: "completeSetup" })}
            >
              Conferma configurazione
            </Button>
          </>
        )}
      </fieldset>
      <div className="personal-toolbar mt-5">
        <Button variant="ghost" disabled={step === 0 || disabled} onClick={() => onStep(step - 1)}>
          Indietro
        </Button>
        {step < 4 && (
          <Button
            disabled={disabled || (step === 0 && !state.accounts.some((a) => !a.archived))}
            onClick={() => onStep(step + 1)}
          >
            Continua
          </Button>
        )}
      </div>
    </>
  );
}
type SetupProps = {
  state: PersistentWorkspace;
  send: (op: FinanceCommand["operation"]) => Promise<boolean>;
  disabled: boolean;
  saveError?: string | undefined;
};
function AccountSetup({ state, send, disabled, saveError }: SetupProps) {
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
                if (await send({ type: "removeSetupAccount", accountId: removed.id }))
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
              Inserisci i dati del conto e il saldo iniziale alla data di partenza dello spazio.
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
                  type: editingAccount ? "updateSetupAccount" : "createAccount",
                  account: {
                    id: editingAccount?.id ?? crypto.randomUUID(),
                    name,
                    short: name.slice(0, 2).toUpperCase(),
                    color: String(d.get("color")),
                    currency: "EUR",
                    role: String(d.get("role")) as "operativo",
                    access: String(d.get("access")) as "immediata",
                    openingDate: state.startDate,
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
                  <select name="role" className="form-select" defaultValue={editingAccount?.role}>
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
function FundSetup({ state, send, disabled, saveError }: SetupProps) {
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
                if (await send({ type: "removeSetupFund", fundId: removed.id })) setRemoving(null);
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
                role: String(d.get("role")) as "operativo" | "riserva",
                targetCents: parseEuroInput(String(d.get("target") || "0")),
                targetDate: String(d.get("date")) || null,
              };
              const operation: FinanceCommand["operation"] = edited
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
          <FundContributionFields
            key={`${edited?.id ?? "new"}:${planRevision}`}
            plan={plan}
            minDate={state.startDate}
          />
          <p className="form-help">
            Le quote automatiche iniziano dopo la conferma della configurazione. Il saldo iniziale
            comprende solo quanto hai già accantonato.
          </p>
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
function CommitmentSetup({
  mode,
  state,
  send,
  disabled,
  saveError,
}: SetupProps & { mode: "liability" | "recurring" }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [recurringCard, setRecurringCard] = useState("");
  const [overridePayment, setOverridePayment] = useState(false);
  const edited =
    mode === "liability"
      ? state.liabilities.find((l) => l.id === editing && !l.archived)
      : undefined;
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
  const recurring = state.recurringRules.filter((r) => !r.archived);
  const liabilities = state.liabilities.filter((l) => !l.archived);
  const [failed, setFailed] = useState(false);
  const [account, setAccount] = useState(state.accounts.find((a) => !a.archived)?.id ?? ""),
    [error, setError] = useState("");
  const [rows, setRows] = useState<{ id: string; date: string; amount: string }[]>([
    { id: crypto.randomUUID(), date: state.startDate, amount: "" },
  ]);
  const [equalInstallments, setEqualInstallments] = useState(false);
  const [equalCount, setEqualCount] = useState("1");
  const [equalAmount, setEqualAmount] = useState("");
  const [equalFirstDate, setEqualFirstDate] = useState(state.startDate);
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
                  aria-label={`Elimina ricorrenza ${item.description}`}
                  title={`Elimina ricorrenza ${item.description}`}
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
                    setAccount(item.installments[0]!.accountId);
                    setRows(
                      item.installments.map((i) => ({
                        id: i.id,
                        date: i.dueDate,
                        amount: (i.amountCents / 100).toFixed(2),
                      })),
                    );
                    const first = item.installments[0]!;
                    const dates =
                      item.installments.length <= 1200
                        ? monthlyInstallmentDates(first.dueDate, item.installments.length)
                        : [];
                    setEqualInstallments(
                      item.installments.every(
                        (i, index) =>
                          i.amountCents === first.amountCents &&
                          i.dueDate === dates[index] &&
                          i.accountId === first.accountId &&
                          i.fundId === first.fundId,
                      ),
                    );
                    setEqualCount(String(item.installments.length));
                    setEqualAmount((first.amountCents / 100).toFixed(2));
                    setEqualFirstDate(first.dueDate);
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
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => {
          setEditing(null);
          setRecurringCard("");
          setOverridePayment(false);
          setRows([{ id: crypto.randomUUID(), date: state.startDate, amount: "" }]);
          setEqualInstallments(false);
          setEqualCount("1");
          setEqualAmount("");
          setEqualFirstDate(state.startDate);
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
                const sourceRows =
                  equalInstallments && equalPlan
                    ? equalPlan.dates.map((date, index) => ({
                        id: rows[index]?.id ?? crypto.randomUUID(),
                        date,
                        amount: equalAmount,
                      }))
                    : rows;
                const installments = sourceRows.map((row) => {
                  const original =
                    !overridePayment && !equalInstallments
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
                  type: edited ? "updateSetupLiability" : "createLiability",
                  liability: {
                    id: edited?.id ?? crypto.randomUUID(),
                    provider: String(d.get("provider")),
                    description,
                    installments,
                  },
                };
              } else
                op = {
                  type: editedRecurring ? "updateSetupRecurring" : "createRecurring",
                  rule: {
                    id: editedRecurring?.id ?? crypto.randomUUID(),
                    description,
                    amountCents,
                    accountId: account,
                    cardId: recurringCard || null,
                    fundId,
                    firstDate: date,
                    frequency: String(d.get("frequency")) as "monthly" | "yearly",
                  },
                };
              if (await send(op)) {
                form.reset();
                setRows([{ id: crypto.randomUUID(), date: state.startDate, amount: "" }]);
                setEqualInstallments(false);
                setEqualCount("1");
                setEqualAmount("");
                setEqualFirstDate(state.startDate);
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
                  : edited?.installments[0]?.accountId === account
                    ? (edited.installments[0].fundId ?? "")
                    : ""
              }
              onChange={() => setOverridePayment(true)}
            >
              <option value="">Senza salvadanaio</option>
              {state.funds
                .filter((f) => !f.archived)
                .filter((f) => f.role === selected?.role)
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
              {edited &&
                edited.installments.some(
                  (i) =>
                    i.accountId !== edited.installments[0]!.accountId ||
                    i.fundId !== edited.installments[0]!.fundId,
                ) && (
                  <p className="form-help">
                    Le rate usano conti o salvadanai diversi. Manteniamo i collegamenti originali;
                    cambiando conto, salvadanaio o scegliendo rate tutte uguali, la selezione si
                    applica a tutto il piano.
                  </p>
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
                      min={state.startDate}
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
                        disabled={disabled || rows.length === 1}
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
                        { id: crypto.randomUUID(), date: state.startDate, amount: "" },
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
                    min={state.startDate}
                    defaultValue={editedRecurring?.firstDate ?? ""}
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
                if (await send({ type: "removeSetupLiability", liabilityId: removed.id }))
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
        title="Elimina ricorrenza"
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
              Eliminare <strong>{removedRecurring.description}</strong> dalle ricorrenze?
            </p>
            <p className="form-help">
              Le sue scadenze non verranno più considerate negli impegni. I saldi dei conti restano
              invariati. Questa operazione non disdice l’abbonamento o l’addebito presso il
              fornitore.
            </p>
            <Button
              variant="destructive"
              disabled={disabled}
              onClick={async () => {
                setFailed(false);
                if (await send({ type: "removeSetupRecurring", recurringId: removedRecurring.id }))
                  setRemoving(null);
                else setFailed(true);
              }}
            >
              <Trash2 size={16} aria-hidden="true" /> Conferma eliminazione
            </Button>
          </div>
        )}
      </PersonalFormDialog>
    </section>
  );
}
function PersonalSummary({ state }: { state: PersistentWorkspace }) {
  const t = persistentAvailability(state, personalToday());
  const liquidity = persistentLiquidityCents(state);
  return (
    <>
      <h2>
        {state.onboarding === "complete"
          ? "Il tuo denaro, oggi"
          : "Controlla la situazione iniziale"}
      </h2>
      <div className="personal-stats">
        <section className="personal-free">
          <span>Libero per le spese</span>
          <strong className="amount">{euro(t.operatingFreeCents / 100, 2)}</strong>
          <p>
            Salvadanai, acquisti carta, rate residue e ricorrenze scoperte dei prossimi 30 giorni
            già considerati.
          </p>
        </section>
        <section className="account-page-summary">
          <span>Patrimonio netto</span>
          <strong className="amount text-3xl block my-3">{euro(t.netWorthCents / 100, 2)}</strong>
          <p>Debito residuo {euro(t.debtCents / 100, 2)}</p>
          <p className="form-help">
            Carte {euro(t.cardDebtCents / 100, 2)} · Finanziamenti{" "}
            {euro(t.installmentDebtCents / 100, 2)}
          </p>
        </section>
      </div>
      <div className="accounts-grid mt-5">
        {(
          [
            ["Accessibile subito", liquidity.immediata],
            ["Con prelievo differito", liquidity.differita],
            ["Vincolato", liquidity.vincolata],
            ["Riserva libera", t.reserveFreeCents],
          ] as const
        ).map(([label, amount]) => (
          <section key={label} className="account-page-summary">
            <span>{label}</span>
            <strong className="amount block my-3">{euro(amount / 100, 2)}</strong>
          </section>
        ))}
      </div>
      <p className="form-help">
        L’accessibilità descrive quando puoi prelevare il denaro, compreso quello già impegnato. Il
        libero per le spese esclude la riserva.
      </p>
      {t.topUpInTransitCents > 0 && (
        <p className="form-help">
          Ricariche in viaggio: {euro(t.topUpInTransitCents / 100, 2)}. Incluse nel patrimonio,
          ancora escluse dal saldo accessibile sui conti.
        </p>
      )}
      <h3 className="mt-6 mb-3">I tuoi conti</h3>
      <div className="accounts-grid">
        {state.accounts
          .filter((a) => !a.archived)
          .map((a) => (
            <article key={a.id} className="personal-account" style={accountColorStyle(a.color)}>
              <div className="account-identity">
                <AccountIcon account={a} />
                <strong>{a.name}</strong>
              </div>
              <div className="account-balance amount">
                {euro(accountBalanceCents(state, a.id) / 100, 2)}
              </div>
              <p className="account-meta">
                {a.role === "operativo" ? "Per le spese" : "In riserva"} · {a.access}
              </p>
            </article>
          ))}
      </div>
      <CreditCardSummary state={state} />
      <LiabilitySummary state={state} />
      <h3 className="mt-6">Salvadanai</h3>
      <ul className="personal-items">
        {state.funds
          .filter((f) => !f.archived)
          .map((f) => (
            <li key={f.id}>
              <PiggyBank size={20} className="summary-fund-icon" aria-hidden="true" />
              <div className="payment-item-main">
                {f.name}
                <FundContributionLine state={state} fundId={f.id} />
              </div>
              <strong>{euro(persistentFundBalanceCents(state, f.id) / 100, 2)}</strong>
            </li>
          ))}
      </ul>
      {state.onboarding === "complete" && (
        <p className="form-help mt-4">
          Configurazione salvata. Puoi chiudere e riprendere da un altro dispositivo.
        </p>
      )}
    </>
  );
}
