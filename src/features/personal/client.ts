import { Amplify } from "aws-amplify";
import {
  fetchAuthSession,
  getCurrentUser,
  signIn,
  confirmSignIn,
  signOut,
  resetPassword,
  confirmResetPassword,
} from "aws-amplify/auth";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { sessionStorage as authStorage } from "aws-amplify/utils";
import {
  workspaceSchema,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
import { personalConfig } from "./config";
let configured = false;
export function configurePersonal() {
  if (typeof window === "undefined") return false;
  const config = personalConfig();
  if (!config) return false;
  if (!configured) {
    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId: config.auth.user_pool_id,
          userPoolClientId: config.auth.user_pool_client_id,
          loginWith: { email: true },
        },
      },
    });
    cognitoUserPoolsTokenProvider.setKeyValueStorage(authStorage);
    configured = true;
  }
  return true;
}
export const personalAuth = {
  getCurrentUser,
  signIn,
  confirmSignIn,
  signOut,
  resetPassword,
  confirmResetPassword,
};
export class PersonalApiError extends Error {
  constructor(
    message: string,
    public readonly uncertain = false,
  ) {
    super(message);
  }
}
const queries = {
  getFinanceWorkspace:
    "query GetWorkspace($workspaceId: ID!) { getFinanceWorkspace(workspaceId: $workspaceId) }",
  createFinanceWorkspace:
    "mutation CreateWorkspace($workspaceId: ID!, $startDate: AWSDate!) { createFinanceWorkspace(workspaceId: $workspaceId, startDate: $startDate) }",
  executeFinanceCommand:
    "mutation ExecuteCommand($input: AWSJSON!) { executeFinanceCommand(input: $input) }",
};
export async function financeRequest(
  operation: keyof typeof queries,
  variables: Record<string, unknown>,
  ownerId: string,
): Promise<PersistentWorkspace> {
  if (!configurePersonal())
    throw new PersonalApiError("Il collegamento al backend non è configurato.");
  const config = personalConfig()!;
  const token = (await fetchAuthSession()).tokens?.idToken?.toString();
  if (!token) throw new PersonalApiError("Accedi nuovamente al tuo spazio.");
  let response: Response;
  try {
    response = await fetch(config.data.url, {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: token },
      body: JSON.stringify({ query: queries[operation], variables }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new PersonalApiError("Esito non confermato. Riprova la stessa operazione.", true);
  }
  if (!response.ok)
    throw new PersonalApiError(
      response.status === 401
        ? "Accesso scaduto: esci e accedi nuovamente."
        : "Servizio non disponibile: riprova la stessa operazione.",
      response.status !== 401,
    );
  let result: {
    data?: Record<string, unknown>;
    errors?: { message?: string; errorType?: string }[];
  };
  try {
    result = await response.json();
  } catch {
    throw new PersonalApiError("Risposta non confermata: riprova la stessa operazione.", true);
  }
  if (result.errors?.length) {
    const message = result.errors[0]?.message ?? "Operazione non riuscita.";
    // These are explicit rejections emitted before a commit, not network outcomes.
    const rejected = [
      "Spazio personale non trovato",
      "Dati modificati: ricarica prima di riprovare",
      "Identificativo già usato per un’altra operazione",
      "Dati aggiornati da un altro dispositivo: ricarica prima di riprovare",
      "Dati della richiesta non validi",
    ];
    throw new PersonalApiError(message, !rejected.includes(message));
  }
  let decoded: unknown = result.data?.[operation];
  try {
    // AWSJSON may contain the JSON string returned by the Lambda resolver.
    // Accept the two transport layers, then always validate the full document.
    for (let layer = 0; layer < 2 && typeof decoded === "string"; layer++) {
      decoded = JSON.parse(decoded);
    }
  } catch {
    throw new PersonalApiError("Risposta non valida: ricarica lo spazio.", true);
  }
  const parsed = workspaceSchema.safeParse(decoded);
  if (!parsed.success)
    throw new PersonalApiError(
      "Il server ha restituito uno spazio in un formato non valido. Riprova il caricamento.",
      true,
    );
  if (parsed.data.ownerId !== ownerId)
    throw new PersonalApiError("Lo spazio restituito non corrisponde alla sessione.", true);
  return parsed.data;
}
export const loadPersonal = (owner: string) =>
  financeRequest("getFinanceWorkspace", { workspaceId: "personal" }, owner);
export const createPersonal = (owner: string, startDate: string) =>
  financeRequest("createFinanceWorkspace", { workspaceId: "personal", startDate }, owner);
export const savePersonal = (owner: string, command: FinanceCommand) =>
  financeRequest("executeFinanceCommand", { input: JSON.stringify(command) }, owner);
export function personalToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"]
    .map((name) => parts.find((p) => p.type === name)?.value)
    .join("-");
}
export function parseEuroInput(input: string): number {
  const value = input.trim().replace(",", ".");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(value))
    throw new Error(
      "Inserisci un importo con al massimo due decimali, senza separatori delle migliaia.",
    );
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  const cents = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
  const amount = Number(negative ? -cents : cents);
  if (!Number.isSafeInteger(amount)) throw new Error("Importo fuori intervallo.");
  return amount;
}
