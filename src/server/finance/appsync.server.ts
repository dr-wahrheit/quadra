import { z } from "zod";
import { FinanceServiceError } from "./dynamodb.server";
import { createFinanceResolver } from "./resolver.server";
const eventSchema = z
  .object({
    identity: z.unknown(),
    fieldName: z.string(),
    arguments: z.record(z.string(), z.unknown()),
  })
  .passthrough();
export function createAppSyncFinanceHandler(resolve: ReturnType<typeof createFinanceResolver>) {
  return async (event: unknown): Promise<string> => {
    const parsed = eventSchema.safeParse(event);
    if (!parsed.success)
      throw new FinanceServiceError("INVALID_COMMAND", "Evento AppSync non valido");
    const { identity, fieldName, arguments: args } = parsed.data;
    let input: unknown = args;
    if (fieldName === "executeFinanceCommand") {
      if (Object.keys(args).length !== 1 || !("input" in args))
        throw new FinanceServiceError("INVALID_COMMAND", "Comando non valido");
      input = args["input"];
    } else if (fieldName === "listAccountMovements") {
      input = Object.fromEntries(
        Object.entries(args).filter(
          ([key, value]) => !(["limit", "from", "to", "cursor"].includes(key) && value === null),
        ),
      );
    }
    return JSON.stringify(await resolve({ identity, fieldName: fieldName, arguments: input }));
  };
}
