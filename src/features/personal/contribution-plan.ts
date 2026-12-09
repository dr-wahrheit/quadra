import type { FinanceCommand, PersistentWorkspace } from "../finance/persistence";
import { parseEuroInput } from "./client";
type Rule = PersistentWorkspace["fundContributionRules"][number];
type Plan = Extract<FinanceCommand["operation"], { type: "setFundContribution" }>["plan"];
export function readContributionPlan(data: FormData, current?: Rule): Plan {
  if (data.get("contributionEnabled") !== "on") return null;
  const amountCents = parseEuroInput(String(data.get("contributionAmount")));
  if (amountCents <= 0) throw new Error("La quota periodica deve essere maggiore di zero.");
  const frequency = String(data.get("contributionFrequency")) as "weekly" | "monthly";
  const firstDate = String(data.get("contributionDate"));
  const unchanged =
    current &&
    current.amountCents === amountCents &&
    current.frequency === frequency &&
    current.firstDate === firstDate;
  return { id: unchanged ? current.id : crypto.randomUUID(), amountCents, frequency, firstDate };
}
