import { AccountSetup, FundSetup, CommitmentSetup, type SetupProps } from "./space-editors";
import { PersonalFormDialog } from "./form-dialog";
import { FundContributionLine } from "./fund-contributions";
import { useFundAccrual } from "./use-fund-accrual";
import { PaymentSettings, CreditCardSummary, LiabilitySummary } from "./payment-tools";
import { AccountIcon } from "./account-icon";
import { accountColorStyle } from "./account-color-style";
import { PersonalOperations } from "./operations";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogOut, RefreshCw, X, PiggyBank } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "../finance/shared";
import {
  applyFinanceCommand,
  persistentAvailability,
  persistentLiquidityCents,
  persistentFundBalanceCents,
  accountBalanceCents,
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
