import { PersonalFormDialog } from "./form-dialog";
import { useState } from "react";
import { PiggyBank } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  fundContributionStatus,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
import { euro } from "../finance/model";
import { personalToday } from "./client";
import { readContributionPlan } from "./contribution-plan";
type Rule = PersistentWorkspace["fundContributionRules"][number];
const money = (c: number) => euro(c / 100, 2);
const date = (d: string) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
export function FundContributionFields({
  plan,
  minDate,
}: {
  plan: Rule | undefined;
  minDate: string;
}) {
  const [enabled, setEnabled] = useState(Boolean(plan));
  return (
    <div className="contribution-fields">
      <label className="payment-checkbox">
        <input
          type="checkbox"
          name="contributionEnabled"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />{" "}
        Accantonamento automatico
      </label>
      {enabled && (
        <>
          <div className="form-two">
            <label className="field">
              Quota periodica (€)
              <input
                name="contributionAmount"
                className="form-input"
                inputMode="decimal"
                required
                defaultValue={plan ? (plan.amountCents / 100).toFixed(2) : ""}
              />
            </label>
            <label className="field">
              Frequenza quota
              <select
                name="contributionFrequency"
                className="form-select"
                defaultValue={plan?.frequency ?? "monthly"}
              >
                <option value="monthly">Mensile</option>
                <option value="weekly">Settimanale</option>
              </select>
            </label>
          </div>
          <label className="field">
            Prima quota automatica
            <input
              name="contributionDate"
              type="date"
              className="form-input"
              required
              min={minDate}
              defaultValue={
                plan && plan.firstDate >= minDate ? plan.firstDate : plan ? "" : personalToday()
              }
            />
          </label>
          <p className="form-help">
            La quota viene accantonata per intero soltanto se il libero del gruppo di conti basta.
            Le quote scoperte restano in attesa. I saldi bancari non cambiano e il piano continua
            finché lo disattivi, anche se raggiungi l’obiettivo.
          </p>
          {plan && (
            <p className="form-help">
              Modificando importo o calendario crei un nuovo piano: scegli una prima data
              consentita. Le quote ancora in attesa del vecchio piano non verranno più applicate;
              gli accantonamenti già fatti rimangono.
            </p>
          )}
        </>
      )}
      {!enabled && plan && (
        <p className="form-help">
          Salvando disattivi le quote future e quelle ancora in attesa. Le somme già accantonate
          restano nel salvadanaio.
        </p>
      )}
    </div>
  );
}
export function FundContributionLine({
  state,
  fundId,
}: {
  state: PersistentWorkspace;
  fundId: string;
}) {
  const item = fundContributionStatus(state, personalToday()).find((s) => s.rule.fundId === fundId);
  if (!item) return null;
  return (
    <p className="form-help">
      Quota {money(item.rule.amountCents)}{" "}
      {item.rule.frequency === "monthly" ? "al mese" : "a settimana"} ·{" "}
      {state.onboarding === "draft"
        ? `Dalla conferma della configurazione, prima scadenza ${date(item.nextDate)}`
        : item.pendingCount
          ? `${item.pendingCount} ${item.pendingCount === 1 ? "quota da accantonare" : "quote da accantonare"}, dalla scadenza ${date(item.nextDate)}`
          : `Prossima quota ${date(item.nextDate)}`}
    </p>
  );
}
export function FundContributionSettings({
  state,
  fundId,
  send,
  disabled,
}: {
  state: PersistentWorkspace;
  fundId: string;
  send: (op: FinanceCommand["operation"]) => Promise<boolean>;
  disabled: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const plan = (state.fundContributionRules ?? []).find((r) => r.fundId === fundId && r.active);
  return (
    <div className="fund-contribution-settings">
      <FundContributionLine state={state} fundId={fundId} />
      <Button
        className="mt-3"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => {
          setEditing((v) => !v);
          setError("");
        }}
      >
        {plan ? "Modifica quota automatica" : "Imposta quota automatica"}
      </Button>
      <PersonalFormDialog
        open={editing}
        onOpenChange={setEditing}
        title="Quota automatica"
        disabled={disabled}
        error={error}
      >
        {editing && (
          <form
            className="dialog-form payment-config-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              try {
                if (
                  await send({
                    type: "setFundContribution",
                    fundId,
                    plan: readContributionPlan(new FormData(e.currentTarget), plan),
                  })
                )
                  setEditing(false);
                else
                  setError(
                    "Salvataggio non riuscito. Chiudi il modulo per verificare la richiesta.",
                  );
              } catch (e) {
                setError(e instanceof Error ? e.message : "Dati non validi");
              }
            }}
          >
            <FundContributionFields plan={plan} minDate={personalToday()} />
            <div className="flex gap-2">
              <Button disabled={disabled}>Salva quota automatica</Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Annulla
              </Button>
            </div>
          </form>
        )}
      </PersonalFormDialog>
    </div>
  );
}
export function FundContributionsSummary({ state }: { state: PersistentWorkspace }) {
  const items = fundContributionStatus(state, personalToday());
  if (!items.length) return null;
  return (
    <section className="account-page-summary" aria-label="Accantonamenti automatici">
      <h2>Accantonamenti automatici</h2>
      <p className="form-help">
        Le quote scoperte verranno riprovate quando il libero del loro gruppo sarà sufficiente. Ogni
        quota accantonata è già inclusa nel saldo del salvadanaio.
      </p>
      <ul className="personal-items">
        {items.map(({ rule }) => (
          <li key={rule.id}>
            <PiggyBank size={20} aria-hidden="true" />
            <div className="payment-item-main">
              <strong>{state.funds.find((f) => f.id === rule.fundId)?.name}</strong>
              <FundContributionLine state={state} fundId={rule.fundId} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
