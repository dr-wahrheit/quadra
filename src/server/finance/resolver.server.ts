import { z } from "zod";
import { dateSchema, idSchema } from "../../features/finance/persistence";
import { DynamoFinanceStore, FinanceServiceError } from "./dynamodb.server";

// Only the AppSync/Lambda runtime may supply identity. This is not JWT verification
// and must never be exposed as an HTTP endpoint accepting a client identity object.
export function createFinanceResolver(
  store: DynamoFinanceStore,
  config: { cognitoIssuer: string; now?: () => Date },
) {
  const issuer = z.string().url().parse(config.cognitoIssuer);
  const now = config.now ?? (() => new Date());
  return async (event: { identity?: unknown; fieldName: string; arguments: unknown }) => {
    const identity = z
      .object({ sub: idSchema, issuer: z.literal(issuer) })
      .passthrough()
      .safeParse(event.identity);
    if (!identity.success) throw new FinanceServiceError("UNAUTHENTICATED", "Accesso richiesto");
    const owner = identity.data.sub;
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Rome",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now());
    dateSchema.parse(today);
    try {
      switch (event.fieldName) {
        case "createFinanceWorkspace": {
          const input = z
            .object({ workspaceId: idSchema, startDate: dateSchema })
            .strict()
            .parse(event.arguments);
          if (input.startDate > today)
            throw new FinanceServiceError("INVALID_COMMAND", "Data di partenza futura");
          return await store.create(owner, input.workspaceId, input.startDate);
        }
        case "getFinanceWorkspace": {
          const input = z.object({ workspaceId: idSchema }).strict().parse(event.arguments);
          return await store.load(owner, input.workspaceId);
        }
        case "executeFinanceCommand":
          return await store.execute(owner, event.arguments, today);
        case "listAccountMovements":
          return await store.movements(owner, event.arguments);
        default:
          throw new FinanceServiceError("INVALID_COMMAND", "Operazione non supportata");
      }
    } catch (error) {
      if (error instanceof FinanceServiceError) throw error;
      if (error instanceof z.ZodError)
        throw new FinanceServiceError("INVALID_COMMAND", "Dati della richiesta non validi");
      // Do not surface SDK payloads, table names or raw storage errors to callers.
      throw new FinanceServiceError(
        "UNAVAILABLE",
        "Servizio temporaneamente non disponibile. Per un salvataggio, riprova con lo stesso identificativo.",
      );
    }
  };
}
