import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, LogOut, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "../finance/shared";
import {
  applyFinanceCommand,
  persistentAvailability,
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
        <Button asChild variant="ghost">
          <Link to="/">
            <ArrowLeft size={14} />
            Esplora la demo
          </Link>
        </Button>
      </header>
      <main className="personal-main">
        {checking ? (
          <p role="status">Verifica della sessione…</p>
        ) : !configured ? (
          <div className="account-page-summary">
            <h1>Collegamento non disponibile</h1>
            <p>
              Questo ambiente non è ancora collegato al backend di Quadra. La demo rimane
              disponibile.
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
      <p>I tuoi dati sono salvati nel tuo spazio. La demo resta separata.</p>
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
  async function refresh() {
    setError("");
    setBusy(true);
    try {
      const next = await loadPersonal(user.userId);
      if (mounted.current) setState(next);
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Caricamento non riuscito.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function execute(command: FinanceCommand) {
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
  }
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
          <Button variant="ghost" size="sm" disabled={busy} onClick={refresh}>
            <RefreshCw size={14} />
            Aggiorna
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
            step={step}
            onStep={setStep}
            send={send}
            disabled={busy || Boolean(pending)}
          />
        ) : (
          <PersonalSummary state={state} />
        )
      ) : (
        <Button onClick={refresh} disabled={busy}>
          Riprova il caricamento
        </Button>
      )}
    </>
  );
}
const steps = ["Conti", "Fondi", "Rate", "Ricorrenze", "Riepilogo"];
function Setup({
  state,
  step,
  onStep,
  send,
  disabled,
}: {
  state: PersistentWorkspace;
  step: number;
  onStep: (n: number) => void;
  send: (op: FinanceCommand["operation"]) => Promise<boolean>;
  disabled: boolean;
}) {
  return (
    <>
      <h1>Configura il tuo spazio</h1>
      <p className="text-sm text-muted-foreground mb-5">
        Saldi iniziali al {state.startDate}. Ogni elemento confermato viene salvato; puoi riprendere
        in seguito.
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
          <AccountSetup state={state} send={send} disabled={disabled} />
        ) : step === 1 ? (
          <FundSetup state={state} send={send} disabled={disabled} />
        ) : step === 2 ? (
          <CommitmentSetup
            key="liability"
            mode="liability"
            state={state}
            send={send}
            disabled={disabled}
          />
        ) : step === 3 ? (
          <CommitmentSetup
            key="recurring"
            mode="recurring"
            state={state}
            send={send}
            disabled={disabled}
          />
        ) : (
          <>
            <PersonalSummary state={state} />
            <p className="form-help my-4">
              I saldi iniziali non sono entrate. Fondi e impegni sono già considerati nel libero.
              Controlla il riepilogo prima di terminare.
            </p>
            <Button
              disabled={disabled || !state.accounts.length}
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
            disabled={disabled || (step === 0 && !state.accounts.length)}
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
};
function AccountSetup({ state, send, disabled }: SetupProps) {
  const [error, setError] = useState("");
  return (
    <section className="account-page-summary">
      <h2>I tuoi conti</h2>
      <p>
        Aggiungi dove si trova il denaro. I risparmi in riserva rimangono separati dalle spese
        quotidiane.
      </p>
      <ul className="personal-items">
        {state.accounts.map((a) => (
          <li key={a.id}>
            <span className={`account-dot account-${a.color}`} />
            {a.name}
            <strong>{euro(a.openingBalanceCents / 100, 2)}</strong>
          </li>
        ))}
      </ul>
      <form
        className="dialog-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            d = new FormData(form);
          setError("");
          try {
            const name = String(d.get("name"));
            const ok = await send({
              type: "createAccount",
              account: {
                id: crypto.randomUUID(),
                name,
                short: name.slice(0, 2).toUpperCase(),
                color: String(d.get("color")) as "mps",
                currency: "EUR",
                role: String(d.get("role")) as "operativo",
                access: String(d.get("access")) as "immediata",
                openingDate: state.startDate,
                openingBalanceCents: parseEuroInput(String(d.get("amount"))),
              },
            });
            if (ok) form.reset();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Dati non validi.");
          }
        }}
      >
        <label className="field">
          Nome del conto
          <input
            className="form-input"
            name="name"
            required
            maxLength={120}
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
            placeholder="0,00"
          />
        </label>
        <div className="form-two">
          <label className="field">
            Ruolo
            <select name="role" className="form-select">
              <option value="operativo">Per le spese</option>
              <option value="riserva">In riserva</option>
            </select>
          </label>
          <label className="field">
            Disponibilità
            <select name="access" className="form-select">
              <option value="immediata">Immediata</option>
              <option value="differita">Differita</option>
              <option value="vincolata">Vincolata</option>
            </select>
          </label>
        </div>
        <label className="field">
          Colore del conto
          <select name="color" className="form-select">
            {["mps", "n26", "satispay", "remunerato", "santander", "coop", "cash"].map(
              (color, i) => (
                <option key={color} value={color}>
                  {["Viola", "Verde", "Rosso", "Terracotta", "Rosa", "Blu", "Sabbia"][i]}
                </option>
              ),
            )}
          </select>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button disabled={disabled}>Salva conto</Button>
      </form>
    </section>
  );
}
function FundSetup({ state, send, disabled }: SetupProps) {
  const [error, setError] = useState("");
  return (
    <section className="account-page-summary">
      <h2>Denaro destinato ai fondi</h2>
      <p>I fondi indicano a cosa servirà il denaro. Non spostano soldi tra conti.</p>
      <ul className="personal-items">
        {state.funds.map((f) => (
          <li key={f.id}>
            {f.name}
            <strong>{euro(persistentFundBalanceCents(state, f.id) / 100, 2)}</strong>
          </li>
        ))}
      </ul>
      <form
        className="dialog-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            d = new FormData(form);
          setError("");
          try {
            if (
              await send({
                type: "createFund",
                fund: {
                  id: crypto.randomUUID(),
                  name: String(d.get("name")),
                  role: String(d.get("role")) as "operativo",
                  targetCents: parseEuroInput(String(d.get("target") || "0")),
                  targetDate: String(d.get("date")) || null,
                },
              })
            )
              form.reset();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Dati non validi.");
          }
        }}
      >
        <label className="field">
          Nome del fondo
          <input name="name" className="form-input" required maxLength={120} />
        </label>
        <div className="form-two">
          <label className="field">
            Obiettivo (€)
            <input
              name="target"
              inputMode="decimal"
              className="form-input"
              placeholder="Facoltativo"
            />
          </label>
          <label className="field">
            Entro il
            <input type="date" name="date" className="form-input" />
          </label>
        </div>
        <label className="field">
          Coperto da
          <select name="role" className="form-select">
            <option value="operativo">Conti per le spese</option>
            <option value="riserva">Risparmi in riserva</option>
          </select>
        </label>
        <Button disabled={disabled}>Crea fondo</Button>
      </form>
      {state.funds.length > 0 && (
        <form
          className="dialog-form mt-6"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              d = new FormData(form);
            setError("");
            try {
              if (
                await send({
                  type: "allocateOpening",
                  entry: {
                    id: crypto.randomUUID(),
                    fundId: String(d.get("fund")),
                    amountCents: parseEuroInput(String(d.get("amount"))),
                    date: state.startDate,
                    kind: "opening",
                  },
                })
              )
                form.reset();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Dati non validi.");
            }
          }}
        >
          <h3>Quanto hai già accantonato?</h3>
          <label className="field">
            Fondo
            <select className="form-select" name="fund">
              {state.funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Importo già accantonato (€)
            <input name="amount" className="form-input" inputMode="decimal" required />
          </label>
          <Button disabled={disabled}>Salva accantonamento</Button>
        </form>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </section>
  );
}
function CommitmentSetup({
  mode,
  state,
  send,
  disabled,
}: SetupProps & { mode: "liability" | "recurring" }) {
  const [account, setAccount] = useState(state.accounts[0]?.id ?? ""),
    [error, setError] = useState("");
  const [rows, setRows] = useState([
    { id: crypto.randomUUID(), date: state.startDate, amount: "" },
  ]);
  const selected = state.accounts.find((a) => a.id === account);
  const debt = mode === "liability";
  return (
    <section className="account-page-summary">
      <h2>{debt ? "Rate ancora da pagare" : "Spese ricorrenti"}</h2>
      <p>
        {debt
          ? "Registra ogni finanziamento con le sue rate residue. Non aggiungerle anche alle ricorrenze."
          : "Registra le spese mensili già note. Le quote scoperte dei prossimi 30 giorni riducono il libero."}
      </p>
      <ul className="personal-items">
        {(debt ? state.liabilities : state.recurringRules).map((item) => (
          <li key={item.id}>
            {item.description}
            <strong>
              {"installments" in item
                ? `${item.installments.length} rate`
                : euro(item.amountCents / 100, 2)}
            </strong>
          </li>
        ))}
      </ul>
      <form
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
              const installments = rows.map((row) => ({
                id: crypto.randomUUID(),
                dueDate: row.date,
                amountCents: parseEuroInput(row.amount),
                accountId: account,
                fundId,
              }));
              op = {
                type: "createLiability",
                liability: {
                  id: crypto.randomUUID(),
                  provider: String(d.get("provider")),
                  description,
                  installments,
                },
              };
            } else
              op = {
                type: "createRecurring",
                rule: {
                  id: crypto.randomUUID(),
                  description,
                  amountCents,
                  accountId: account,
                  fundId,
                  firstDate: date,
                  frequency: "monthly",
                },
              };
            if (await send(op)) {
              form.reset();
              setRows([{ id: crypto.randomUUID(), date: state.startDate, amount: "" }]);
            }
          } catch (e) {
            setError(e instanceof Error ? e.message : "Dati non validi.");
          }
        }}
      >
        {debt && (
          <label className="field">
            Finanziatore
            <input name="provider" className="form-input" required placeholder="Es. Klarna" />
          </label>
        )}
        <label className="field">
          Descrizione
          <input name="description" className="form-input" required maxLength={200} />
        </label>
        <label className="field">
          Conto di pagamento
          <select
            className="form-select"
            value={account}
            onChange={(e) => setAccount(e.target.value)}
          >
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Fondo di copertura
          <select name="fund" className="form-select" key={account}>
            <option value="">Senza fondo</option>
            {state.funds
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
                        all.map((r) => (r.id === row.id ? { ...r, date: e.target.value } : r)),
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
                        all.map((r) => (r.id === row.id ? { ...r, amount: e.target.value } : r)),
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
              Aggiungi rata
            </Button>
          </div>
        ) : (
          <div className="form-two">
            <label className="field">
              Importo mensile (€)
              <input name="amount" className="form-input" required inputMode="decimal" />
            </label>
            <label className="field">
              Prima scadenza
              <input
                name="date"
                type="date"
                className="form-input"
                required
                min={state.startDate}
              />
            </label>
          </div>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <Button disabled={disabled || !account}>
          {debt ? "Salva finanziamento" : "Salva ricorrenza"}
        </Button>
      </form>
    </section>
  );
}
function PersonalSummary({ state }: { state: PersistentWorkspace }) {
  const t = persistentAvailability(state, personalToday());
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
          <p>Fondi, rate e ricorrenze scoperte dei prossimi 30 giorni già considerati.</p>
        </section>
        <section className="account-page-summary">
          <span>Patrimonio netto</span>
          <strong className="amount text-3xl block my-3">{euro(t.netWorthCents / 100, 2)}</strong>
          <p>Debito residuo {euro(t.debtCents / 100, 2)}</p>
        </section>
      </div>
      <h3 className="mt-6 mb-3">I tuoi conti</h3>
      <div className="accounts-grid">
        {state.accounts.map((a) => (
          <article key={a.id} className={`personal-account account-${a.color}`}>
            <div className="account-identity">
              <span className="account-mark">{a.short}</span>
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
      <h3 className="mt-6">Fondi</h3>
      <ul className="personal-items">
        {state.funds.map((f) => (
          <li key={f.id}>
            {f.name}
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
