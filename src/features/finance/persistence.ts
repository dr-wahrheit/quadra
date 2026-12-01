import { z } from "zod";

// Backend-neutral contract. No demo fixtures, credentials or browser storage.
const id = z.string().trim().min(1).max(200);
export const centsSchema = z
  .number()
  .int()
  .refine(Number.isSafeInteger, "Importo fuori intervallo");
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const date = new Date(`${s}T12:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === s;
  }, "Data non valida");
const role = z.enum(["operativo", "riserva"]);
export const accountSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(120),
    short: z.string().trim().min(1).max(10),
    color: z.enum(["mps", "n26", "satispay", "remunerato", "santander", "coop", "cash"]),
    currency: z.literal("EUR"),
    role,
    access: z.enum(["immediata", "differita", "vincolata"]),
    openingDate: dateSchema,
    openingBalanceCents: centsSchema,
  })
  .strict();
export const fundSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(120),
    role,
    targetCents: centsSchema.nonnegative(),
    targetDate: dateSchema.nullable(),
  })
  .strict();
const openingEntrySchema = z
  .object({
    id,
    fundId: id,
    amountCents: centsSchema.positive(),
    date: dateSchema,
    kind: z.literal("opening"),
  })
  .strict();
export const workspaceSchema = z
  .object({
    schemaVersion: z.literal(1),
    id,
    ownerId: id,
    version: z.number().int().nonnegative().refine(Number.isSafeInteger),
    startDate: dateSchema,
    onboarding: z.enum(["draft", "complete"]),
    accounts: z.array(accountSchema),
    funds: z.array(fundSchema),
    openingEntries: z.array(openingEntrySchema),
    receipts: z.array(
      z.object({ id, payload: z.string(), version: z.number().int().nonnegative() }).strict(),
    ),
  })
  .strict();
export type PersistentWorkspace = z.infer<typeof workspaceSchema>;
export const setupCommandSchema = z
  .object({
    id,
    workspaceId: id,
    expectedVersion: z.number().int().nonnegative().refine(Number.isSafeInteger),
    operation: z.discriminatedUnion("type", [
      z.object({ type: z.literal("createAccount"), account: accountSchema }).strict(),
      z.object({ type: z.literal("createFund"), fund: fundSchema }).strict(),
      z.object({ type: z.literal("allocateOpening"), entry: openingEntrySchema }).strict(),
      z.object({ type: z.literal("completeSetup") }).strict(),
    ]),
  })
  .strict();
export type SetupCommand = z.infer<typeof setupCommandSchema>;
export function createWorkspace(input: {
  id: string;
  ownerId: string;
  startDate: string;
}): PersistentWorkspace {
  return workspaceSchema.parse({
    ...input,
    schemaVersion: 1,
    version: 0,
    onboarding: "draft",
    accounts: [],
    funds: [],
    openingEntries: [],
    receipts: [],
  });
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
// Must be executed behind authentication. actorId comes from the authenticated
// server context, never from a client-supplied owner field. Persist the returned
// workspace AND receipt with a conditional version check in one atomic write.
export function applySetupCommand(
  workspace: PersistentWorkspace,
  input: unknown,
  actorId: string,
): PersistentWorkspace {
  const state = workspaceSchema.parse(workspace);
  const command = setupCommandSchema.parse(input);
  if (state.ownerId !== actorId || state.id !== command.workspaceId)
    throw new Error("Spazio non accessibile");
  const payload = canonical(command);
  const receipt = state.receipts.find((r) => r.id === command.id);
  if (receipt) {
    if (receipt.payload !== payload)
      throw new Error("Identificativo già usato per un’altra operazione");
    return state;
  }
  if (command.expectedVersion !== state.version)
    throw new Error("Dati aggiornati da un altro dispositivo: ricarica prima di riprovare");
  if (state.onboarding !== "draft") throw new Error("Configurazione iniziale già completata");
  const op = command.operation;
  switch (op.type) {
    case "createAccount":
      if (state.accounts.some((a) => a.id === op.account.id)) throw new Error("Conto già presente");
      if (op.account.openingDate !== state.startDate)
        throw new Error("Il saldo iniziale deve riferirsi alla data di partenza");
      state.accounts.push(op.account);
      break;
    case "createFund":
      if (state.funds.some((f) => f.id === op.fund.id)) throw new Error("Fondo già presente");
      state.funds.push(op.fund);
      break;
    case "allocateOpening": {
      const fund = state.funds.find((f) => f.id === op.entry.fundId);
      if (!fund) throw new Error("Fondo non trovato");
      if (op.entry.date !== state.startDate) throw new Error("Allocazione iniziale fuori data");
      if (state.openingEntries.some((e) => e.id === op.entry.id))
        throw new Error("Allocazione già presente");
      const available = state.accounts
        .filter((a) => a.role === fund.role)
        .reduce((s, a) => s + BigInt(a.openingBalanceCents), 0n);
      const reserved = state.openingEntries
        .filter((e) => state.funds.find((f) => f.id === e.fundId)?.role === fund.role)
        .reduce((s, e) => s + BigInt(e.amountCents), 0n);
      if (reserved + BigInt(op.entry.amountCents) > available)
        throw new Error("Fondi senza copertura nel perimetro scelto");
      state.openingEntries.push(op.entry);
      break;
    }
    case "completeSetup":
      if (!state.accounts.length) throw new Error("Inserisci almeno un conto");
      state.onboarding = "complete";
      break;
  }
  state.version += 1;
  state.receipts.push({ id: command.id, payload, version: state.version });
  return workspaceSchema.parse(state);
}
