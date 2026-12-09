import { z } from "zod";

// Backend-neutral contract. No demo fixtures, credentials or browser storage.
export const idSchema = z.string().trim().min(1).max(200);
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
const id = idSchema;
const role = z.enum(["operativo", "riserva"]);
const accountInputSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(120),
    short: z.string().trim().min(1).max(10),
    color: z.union([
      z.enum(["mps", "n26", "satispay", "remunerato", "santander", "coop", "cash"]),
      z.string().regex(/^#[0-9a-fA-F]{6}$/, "Usa un colore nel formato #RRGGBB"),
    ]),
    currency: z.literal("EUR"),
    role,
    access: z.enum(["immediata", "differita", "vincolata"]),
    openingDate: dateSchema,
    openingBalanceCents: centsSchema,
  })
  .strict();
export const accountSchema = accountInputSchema.extend({ archived: z.boolean().default(false) });
const fundInputSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(120),
    role,
    targetCents: centsSchema.nonnegative(),
    targetDate: dateSchema.nullable(),
  })
  .strict();
export const fundSchema = fundInputSchema.extend({ archived: z.boolean().default(false) });
const openingEntrySchema = z
  .object({
    id,
    fundId: id,
    amountCents: centsSchema.positive(),
    date: dateSchema,
    kind: z.literal("opening"),
  })
  .strict();
export const liabilitySchema = z
  .object({
    id,
    provider: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(200),
    installments: z
      .array(
        z
          .object({
            id,
            dueDate: dateSchema,
            amountCents: centsSchema.positive(),
            accountId: id,
            fundId: id.nullable(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export const recurringSchema = z
  .object({
    id,
    description: z.string().trim().min(1).max(200),
    amountCents: centsSchema.positive(),
    accountId: id,
    fundId: id.nullable(),
    firstDate: dateSchema,
    frequency: z.literal("monthly"),
  })
  .strict();
const movementSchema = z
  .object({
    id,
    accountId: id,
    destinationId: id.nullable(),
    kind: z.enum(["income", "expense", "transfer"]),
    amountCents: centsSchema.positive(),
    date: dateSchema,
    description: z.string().trim().min(1).max(200),
    fundId: id.nullable(),
    installmentId: id.nullable(),
    recurringId: id.nullable(),
    occurrenceDate: dateSchema.nullable(),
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
    openingEntries: z.array(openingEntrySchema.extend({ amountCents: centsSchema.nonnegative() })),
    liabilities: z.array(liabilitySchema).default([]),
    recurringRules: z.array(recurringSchema).default([]),
    movements: z.array(movementSchema).default([]),
    fundEntries: z
      .array(
        z
          .object({
            id: z.string().min(1).max(256),
            fundId: id,
            movementId: id.nullable(),
            date: dateSchema,
            amountCents: centsSchema.refine((n) => n !== 0),
            kind: z.enum(["use", "allocation", "release", "reversal"]),
          })
          .strict(),
      )
      .default([]),
    corrections: z
      .array(
        z
          .object({
            id,
            movementId: id,
            replacementId: id.nullable(),
            reason: z.string().trim().min(1).max(500),
            date: dateSchema,
          })
          .strict(),
      )
      .default([]),
    snapshots: z
      .array(
        z
          .object({
            id,
            accountId: id,
            date: dateSchema,
            registeredCents: centsSchema,
            observedCents: centsSchema,
            reason: z.string().trim().min(1).max(500),
            movementIds: z.array(id),
          })
          .strict(),
      )
      .default([]),
    reserveTransfers: z
      .array(
        z
          .object({
            id,
            accountId: id,
            destinationId: id,
            amountCents: centsSchema.positive(),
            requestedDate: dateSchema,
            expectedDate: dateSchema.nullable(),
            sentDate: dateSchema.nullable(),
            receivedDate: dateSchema.nullable(),
            status: z.enum(["requested", "in_transit", "received", "cancelled"]),
          })
          .strict(),
      )
      .default([]),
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
      z.object({ type: z.literal("updateSetupStartDate"), startDate: dateSchema }).strict(),
      z.object({ type: z.literal("createAccount"), account: accountInputSchema }).strict(),
      z.object({ type: z.literal("updateSetupAccount"), account: accountInputSchema }).strict(),
      z.object({ type: z.literal("removeSetupAccount"), accountId: id }).strict(),
      z
        .object({
          type: z.literal("createFund"),
          fund: fundInputSchema,
          openingEntry: openingEntrySchema.optional(),
        })
        .strict(),
      z
        .object({
          type: z.literal("updateSetupFund"),
          fund: fundInputSchema,
          openingAmountCents: centsSchema.nonnegative(),
          openingEntryId: id,
        })
        .strict(),
      z.object({ type: z.literal("removeSetupFund"), fundId: id }).strict(),
      z.object({ type: z.literal("allocateOpening"), entry: openingEntrySchema }).strict(),
      z.object({ type: z.literal("createLiability"), liability: liabilitySchema }).strict(),
      z.object({ type: z.literal("createRecurring"), rule: recurringSchema }).strict(),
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
export const financeCommandSchema = setupCommandSchema.extend({
  operation: z.discriminatedUnion("type", [
    ...setupCommandSchema.shape.operation.options,
    z.object({ type: z.literal("recordMovement"), movement: movementSchema }).strict(),
    z
      .object({
        type: z.literal("allocateFund"),
        fundId: id,
        amountCents: centsSchema.refine((n) => n !== 0),
        date: dateSchema,
      })
      .strict(),
    z
      .object({
        type: z.literal("reconcile"),
        accountId: id,
        observedCents: centsSchema,
        reason: z.string().trim().min(1).max(500),
      })
      .strict(),
    z
      .object({
        type: z.literal("requestReserveTransfer"),
        transferId: id,
        accountId: id,
        destinationId: id,
        amountCents: centsSchema.positive(),
        expectedDate: dateSchema.nullable(),
      })
      .strict(),
    z
      .object({
        type: z.literal("advanceReserveTransfer"),
        transferId: id,
        action: z.enum(["send", "receive", "cancel"]),
      })
      .strict(),
    z
      .object({
        type: z.literal("correctMovement"),
        movementId: id,
        reason: z.string().trim().min(1).max(500),
        replacement: movementSchema.nullable(),
      })
      .strict(),
  ]),
});
export function financeCommandPayload(input: unknown): string {
  return canonical(financeCommandSchema.parse(input));
}
export type FinanceCommand = z.infer<typeof financeCommandSchema>;

function safeNumber(value: bigint): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error("Totale fuori intervallo");
  return number;
}
function activeMovements(state: PersistentWorkspace) {
  const reversed = new Set(state.corrections.map((c) => c.movementId));
  return state.movements.filter((m) => !reversed.has(m.id));
}
function accountReservedCents(state: PersistentWorkspace, accountId: string): bigint {
  return state.reserveTransfers
    .filter((t) => t.accountId === accountId && t.status === "requested")
    .reduce((s, t) => s + BigInt(t.amountCents), 0n);
}
export function accountBalanceCents(state: PersistentWorkspace, accountId: string): number {
  const account = state.accounts.find((a) => a.id === accountId && !a.archived);
  if (!account) throw new Error("Conto non trovato");
  return safeNumber(
    activeMovements(state).reduce(
      (balance, m) =>
        balance +
        (m.accountId === accountId
          ? BigInt(m.kind === "income" ? m.amountCents : -m.amountCents)
          : 0n) +
        (m.destinationId === accountId ? BigInt(m.amountCents) : 0n),
      BigInt(account.openingBalanceCents) +
        state.snapshots
          .filter((s) => s.accountId === accountId)
          .reduce((sum, s) => sum + BigInt(s.observedCents) - BigInt(s.registeredCents), 0n) +
        state.reserveTransfers.reduce(
          (sum, t) =>
            sum -
            (t.accountId === accountId && (t.status === "in_transit" || t.status === "received")
              ? BigInt(t.amountCents)
              : 0n) +
            (t.destinationId === accountId && t.status === "received" ? BigInt(t.amountCents) : 0n),
          0n,
        ),
    ),
  );
}
export function persistentFundBalanceCents(state: PersistentWorkspace, fundId: string): number {
  if (!state.funds.some((f) => f.id === fundId && !f.archived))
    throw new Error("Fondo non trovato");
  return safeNumber(
    state.openingEntries
      .filter((e) => e.fundId === fundId)
      .reduce((s, e) => s + BigInt(e.amountCents), 0n) +
      state.fundEntries
        .filter((e) => e.fundId === fundId)
        .reduce((s, e) => s + BigInt(e.amountCents), 0n),
  );
}
export function persistentLiquidityCents(state: PersistentWorkspace) {
  const balances = { immediata: 0n, differita: 0n, vincolata: 0n };
  for (const account of state.accounts.filter((a) => !a.archived))
    balances[account.access] += BigInt(accountBalanceCents(state, account.id));
  return {
    immediata: safeNumber(balances.immediata),
    differita: safeNumber(balances.differita),
    vincolata: safeNumber(balances.vincolata),
  };
}
function monthlyDate(firstDate: string, offset: number): string {
  const [, month, day] = firstDate.split("-").map(Number) as [number, number, number];
  const date = new Date(`${firstDate.slice(0, 4)}-01-01T12:00:00Z`);
  date.setUTCMonth(month - 1 + offset);
  const monthEnd = new Date(date);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
  monthEnd.setUTCDate(0);
  const last = monthEnd.getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return date.toISOString().slice(0, 10);
}
export function monthlyInstallmentDates(firstDate: string, count: number): string[] {
  dateSchema.parse(firstDate);
  if (!Number.isInteger(count) || count < 1 || count > 1200)
    throw new Error("Indica un numero di rate da 1 a 1200.");
  return Array.from({ length: count }, (_, index) =>
    dateSchema.parse(monthlyDate(firstDate, index)),
  );
}
export function recurringDates(firstDate: string, from: string, to: string): string[] {
  dateSchema.parse(firstDate);
  dateSchema.parse(from);
  dateSchema.parse(to);
  const offset = Math.max(
    0,
    (Number(from.slice(0, 4)) - Number(firstDate.slice(0, 4))) * 12 +
      Number(from.slice(5, 7)) -
      Number(firstDate.slice(5, 7)),
  );
  const dates: string[] = [];
  for (let i = offset; ; i++) {
    const date = monthlyDate(firstDate, i);
    if (date > to) break;
    if (date >= from) dates.push(date);
  }
  return dates;
}
// All remaining installments are committed. Only uncovered recurring expenses in
// the next 30 calendar days are committed. Allocate shared fund coverage once,
// chronologically, including installment reservations before recurring expenses.
export function persistentAvailability(state: PersistentWorkspace, today: string) {
  dateSchema.parse(today);
  const end = new Date(`${today}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 29);
  const movements = activeMovements(state);
  const cover = new Map(
    state.funds
      .filter((f) => !f.archived)
      .map((f) => [f.id, persistentFundBalanceCents(state, f.id)]),
  );
  const assets = { operativo: 0n, riserva: 0n };
  const funds = { operativo: 0n, riserva: 0n };
  const uncovered = { operativo: 0n, riserva: 0n };
  for (const a of state.accounts.filter((a) => !a.archived))
    assets[a.role] += BigInt(accountBalanceCents(state, a.id));
  for (const f of state.funds.filter((f) => !f.archived))
    funds[f.role] += BigInt(cover.get(f.id) ?? 0);
  const installments = state.liabilities
    .flatMap((l) => l.installments)
    .filter((i) => !movements.some((m) => m.installmentId === i.id));
  const recurring = state.recurringRules.flatMap((rule) =>
    recurringDates(rule.firstDate, today, end.toISOString().slice(0, 10))
      .filter(
        (date) => !movements.some((m) => m.recurringId === rule.id && m.occurrenceDate === date),
      )
      .map((date) => ({ ...rule, dueDate: date })),
  );
  for (const item of [
    ...installments.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    ...recurring.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
  ]) {
    const account = state.accounts.find((a) => a.id === item.accountId && !a.archived);
    if (!account) throw new Error("Conto dell’impegno non trovato");
    const available = item.fundId ? (cover.get(item.fundId) ?? 0) : 0;
    const covered = Math.min(item.amountCents, available);
    if (item.fundId) cover.set(item.fundId, available - covered);
    uncovered[account.role] += BigInt(item.amountCents - covered);
  }
  const inTransit = state.reserveTransfers
    .filter((t) => t.status === "in_transit")
    .reduce((sum, t) => sum + BigInt(t.amountCents), 0n);
  assets.riserva += inTransit;
  const holds = state.reserveTransfers
    .filter((t) => t.status === "requested" || t.status === "in_transit")
    .reduce((sum, t) => sum + BigInt(t.amountCents), 0n);
  const debt = installments.reduce((s, i) => s + BigInt(i.amountCents), 0n);
  return {
    operatingFreeCents: safeNumber(assets.operativo - funds.operativo - uncovered.operativo),
    reserveFreeCents: safeNumber(assets.riserva - funds.riserva - uncovered.riserva - holds),
    netWorthCents: safeNumber(assets.operativo + assets.riserva - debt),
    debtCents: safeNumber(debt),
    inTransitCents: safeNumber(inTransit),
    reservedTransferCents: safeNumber(holds),
  };
}
function checkReferences(state: PersistentWorkspace, accountId: string, fundId: string | null) {
  const account = state.accounts.find((a) => a.id === accountId && !a.archived);
  if (!account) throw new Error("Conto non trovato");
  if (fundId) {
    const fund = state.funds.find((f) => f.id === fundId && !f.archived);
    if (!fund || fund.role !== account.role)
      throw new Error("Fondo e conto devono appartenere allo stesso perimetro");
  }
  return account;
}
function recordMovement(
  state: PersistentWorkspace,
  m: z.infer<typeof movementSchema>,
  today: string,
) {
  if (m.date < state.startDate || m.date > today)
    throw new Error("Data del movimento fuori periodo");
  if (state.movements.some((t) => t.id === m.id)) throw new Error("Movimento già presente");
  if (
    state.snapshots.some(
      (s) => (s.accountId === m.accountId || s.accountId === m.destinationId) && m.date < s.date,
    )
  )
    throw new Error("Movimento precedente all’ultima riconciliazione");
  const account = checkReferences(state, m.accountId, m.fundId);
  if (m.kind !== "expense" && (m.fundId || m.installmentId || m.recurringId || m.occurrenceDate))
    throw new Error("Collegamenti consentiti soltanto per le spese");
  if (m.kind === "transfer") {
    const dest = checkReferences(state, m.destinationId ?? "", null);
    if (dest.id === account.id || dest.role !== account.role)
      throw new Error(
        "Trasferimento non valido: usa il percorso di prelievo per cambiare perimetro",
      );
  } else if (m.destinationId) throw new Error("Destinazione consentita solo per i trasferimenti");
  if (
    m.kind !== "income" &&
    BigInt(accountBalanceCents(state, account.id)) - accountReservedCents(state, account.id) <
      BigInt(m.amountCents)
  )
    throw new Error("Saldo conto insufficiente");
  if (m.fundId && persistentFundBalanceCents(state, m.fundId) < m.amountCents)
    throw new Error("Saldo fondo insufficiente");
  if (m.installmentId) {
    const installment = state.liabilities
      .flatMap((l) => l.installments)
      .find((i) => i.id === m.installmentId);
    if (
      !installment ||
      installment.accountId !== m.accountId ||
      installment.fundId !== m.fundId ||
      installment.amountCents !== m.amountCents
    )
      throw new Error("Rata non corrispondente al pagamento");
    if (m.recurringId || activeMovements(state).some((t) => t.installmentId === m.installmentId))
      throw new Error("Rata già pagata o collegamento ambiguo");
  }
  if (Boolean(m.recurringId) !== Boolean(m.occurrenceDate))
    throw new Error("Ricorrenza e scadenza devono essere indicate insieme");
  if (m.recurringId) {
    const rule = state.recurringRules.find((r) => r.id === m.recurringId);
    if (
      !rule ||
      rule.accountId !== m.accountId ||
      rule.fundId !== m.fundId ||
      !recurringDates(rule.firstDate, m.occurrenceDate!, m.occurrenceDate!).length
    )
      throw new Error("Scadenza ricorrente non corrispondente");
    if (
      activeMovements(state).some(
        (t) => t.recurringId === m.recurringId && t.occurrenceDate === m.occurrenceDate,
      )
    )
      throw new Error("Scadenza già pagata");
  }
  state.movements.push(m);
  if (m.fundId)
    state.fundEntries.push({
      id: `${m.id}:fund`,
      fundId: m.fundId,
      movementId: m.id,
      date: m.date,
      amountCents: -m.amountCents,
      kind: "use",
    });
  const t = persistentAvailability(state, today);
  if (t.operatingFreeCents < 0 || t.reserveFreeCents < 0)
    throw new Error("La spesa lascerebbe impegni senza copertura");
}
function assertCoverage(state: PersistentWorkspace, today: string) {
  for (const a of state.accounts.filter((a) => !a.archived))
    if (BigInt(accountBalanceCents(state, a.id)) < accountReservedCents(state, a.id))
      throw new Error("Saldo conto insufficiente per i prelievi richiesti");
  for (const f of state.funds.filter((f) => !f.archived))
    if (persistentFundBalanceCents(state, f.id) < 0) throw new Error("Saldo fondo insufficiente");
  const t = persistentAvailability(state, today);
  if (t.operatingFreeCents < 0 || t.reserveFreeCents < 0)
    throw new Error("Impegni senza copertura");
}
function hasAccountHistory(state: PersistentWorkspace, accountId: string): boolean {
  return (
    state.movements.some((m) => m.accountId === accountId || m.destinationId === accountId) ||
    state.snapshots.some((s) => s.accountId === accountId) ||
    state.reserveTransfers.some((t) => t.accountId === accountId || t.destinationId === accountId)
  );
}
function assertSetupCoverage(
  before: ReturnType<typeof persistentAvailability>,
  after: ReturnType<typeof persistentAvailability>,
) {
  // A draft may already be underfunded: permit corrections that improve it,
  // while never consuming coverage that was already available.
  if (
    after.operatingFreeCents < Math.min(0, before.operatingFreeCents) ||
    after.reserveFreeCents < Math.min(0, before.reserveFreeCents)
  )
    throw new Error("La modifica lascerebbe fondi o impegni senza copertura");
}
function addOpeningEntry(state: PersistentWorkspace, entry: z.infer<typeof openingEntrySchema>) {
  const fund = state.funds.find((f) => f.id === entry.fundId && !f.archived);
  if (!fund) throw new Error("Fondo non trovato");
  if (entry.date !== state.startDate) throw new Error("Allocazione iniziale fuori data");
  if (state.openingEntries.some((e) => e.id === entry.id))
    throw new Error("Allocazione già presente");
  const available = state.accounts
    .filter((a) => a.role === fund.role && !a.archived)
    .reduce((s, a) => s + BigInt(a.openingBalanceCents), 0n);
  const reserved = state.openingEntries
    .filter((e) => state.funds.find((f) => f.id === e.fundId && !f.archived)?.role === fund.role)
    .reduce((s, e) => s + BigInt(e.amountCents), 0n);
  if (reserved + BigInt(entry.amountCents) > available)
    throw new Error("Fondi senza copertura nel perimetro scelto");
  state.openingEntries.push(entry);
}
// actorId and today must come from the trusted server context. The adapter must
// atomically persist the result and receipt with an expected-version condition.
export function applyFinanceCommand(
  workspace: PersistentWorkspace,
  input: unknown,
  actorId: string,
  today: string,
): PersistentWorkspace {
  dateSchema.parse(today);
  const state = workspaceSchema.parse(workspace);
  const command = financeCommandSchema.parse(input);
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
  const op = command.operation;
  const isSetup = setupCommandSchema.shape.operation.safeParse(op).success;
  if (isSetup && state.onboarding !== "draft")
    throw new Error("Configurazione iniziale già completata");
  if (!isSetup && state.onboarding !== "complete")
    throw new Error("Completa prima la configurazione");
  switch (op.type) {
    case "updateSetupStartDate": {
      if (op.startDate > today) throw new Error("La data di partenza non può essere futura");
      if (
        state.movements.length ||
        state.fundEntries.length ||
        state.snapshots.length ||
        state.corrections.length ||
        state.reserveTransfers.length
      )
        throw new Error("Lo spazio ha uno storico: la data di partenza non può essere modificata");
      if (
        state.liabilities.some((l) => l.installments.some((i) => i.dueDate < op.startDate)) ||
        state.recurringRules.some((r) => r.firstDate < op.startDate)
      )
        throw new Error(
          "La nuova data supera una scadenza già inserita. Scegli una data precedente o uguale alla prima scadenza",
        );
      state.startDate = op.startDate;
      for (const account of state.accounts) account.openingDate = op.startDate;
      for (const entry of state.openingEntries) entry.date = op.startDate;
      break;
    }
    case "createAccount":
      if (state.accounts.some((a) => a.id === op.account.id)) throw new Error("Conto già presente");
      if (op.account.openingDate !== state.startDate)
        throw new Error("Il saldo iniziale deve riferirsi alla data di partenza");
      state.accounts.push({ ...op.account, archived: false });
      break;
    case "updateSetupAccount": {
      const index = state.accounts.findIndex((a) => a.id === op.account.id && !a.archived);
      if (index < 0) throw new Error("Conto non trovato");
      if (op.account.openingDate !== state.startDate)
        throw new Error("Il saldo iniziale deve riferirsi alla data di partenza");
      const previous = state.accounts[index]!;
      if (
        (previous.role !== op.account.role ||
          previous.openingBalanceCents !== op.account.openingBalanceCents) &&
        hasAccountHistory(state, previous.id)
      )
        throw new Error(
          "Il conto ha uno storico: il saldo iniziale e il ruolo non possono essere riscritti",
        );
      const before = persistentAvailability(state, today);
      state.accounts[index] = { ...op.account, archived: false };
      for (const rule of state.recurringRules.filter((r) => r.accountId === previous.id))
        checkReferences(state, previous.id, rule.fundId);
      for (const installment of state.liabilities
        .flatMap((l) => l.installments)
        .filter((i) => i.accountId === previous.id))
        checkReferences(state, previous.id, installment.fundId);
      if (
        previous.role !== op.account.role ||
        previous.openingBalanceCents !== op.account.openingBalanceCents
      )
        assertSetupCoverage(before, persistentAvailability(state, today));
      break;
    }
    case "removeSetupAccount": {
      const account = checkReferences(state, op.accountId, null);
      if (hasAccountHistory(state, account.id))
        throw new Error(
          "Il conto ha movimenti, verifiche o prelievi collegati e non può essere rimosso",
        );
      if (
        state.recurringRules.some((r) => r.accountId === account.id) ||
        state.liabilities.some((l) => l.installments.some((i) => i.accountId === account.id))
      )
        throw new Error("Il conto ha rate o ricorrenze collegate e non può essere rimosso");
      const before = persistentAvailability(state, today);
      account.archived = true;
      assertSetupCoverage(before, persistentAvailability(state, today));
      break;
    }
    case "createFund":
      if (state.funds.some((f) => f.id === op.fund.id)) throw new Error("Fondo già presente");
      state.funds.push({ ...op.fund, archived: false });
      if (op.openingEntry) {
        if (op.openingEntry.fundId !== op.fund.id)
          throw new Error("L’accantonamento iniziale deve riferirsi al salvadanaio creato");
        addOpeningEntry(state, op.openingEntry);
      }
      break;
    case "updateSetupFund": {
      const previous = state.funds.find((f) => f.id === op.fund.id && !f.archived);
      if (!previous) throw new Error("Salvadanaio non trovato");
      if (
        state.movements.some((m) => m.fundId === previous.id) ||
        state.fundEntries.some((e) => e.fundId === previous.id)
      )
        throw new Error("Il salvadanaio ha uno storico e non può essere riscritto");
      const before = persistentAvailability(state, today);
      const previousBalance = persistentFundBalanceCents(state, previous.id);
      const previousRole = previous.role;
      Object.assign(previous, op.fund);
      for (const rule of state.recurringRules.filter((r) => r.fundId === previous.id))
        checkReferences(state, rule.accountId, previous.id);
      for (const installment of state.liabilities
        .flatMap((l) => l.installments)
        .filter((i) => i.fundId === previous.id))
        checkReferences(state, installment.accountId, previous.id);
      const entries = state.openingEntries.filter((e) => e.fundId === previous.id);
      if (entries.length) {
        entries[0]!.amountCents = op.openingAmountCents;
        for (const entry of entries.slice(1)) entry.amountCents = 0;
      } else if (op.openingAmountCents > 0) {
        addOpeningEntry(state, {
          id: op.openingEntryId,
          fundId: previous.id,
          amountCents: op.openingAmountCents,
          date: state.startDate,
          kind: "opening",
        });
      }
      if (previousBalance !== op.openingAmountCents || previousRole !== op.fund.role)
        assertSetupCoverage(before, persistentAvailability(state, today));
      break;
    }
    case "removeSetupFund": {
      const fund = state.funds.find((f) => f.id === op.fundId && !f.archived);
      if (!fund) throw new Error("Salvadanaio non trovato");
      if (
        state.movements.some((m) => m.fundId === fund.id) ||
        state.fundEntries.some((e) => e.fundId === fund.id) ||
        state.recurringRules.some((r) => r.fundId === fund.id) ||
        state.liabilities.some((l) => l.installments.some((i) => i.fundId === fund.id))
      )
        throw new Error(
          "Il salvadanaio ha rate, ricorrenze o movimenti collegati e non può essere rimosso",
        );
      fund.archived = true;
      break;
    }
    case "allocateOpening": {
      addOpeningEntry(state, op.entry);
      break;
    }
    case "createLiability": {
      if (state.liabilities.some((l) => l.id === op.liability.id))
        throw new Error("Finanziamento già presente");
      const ids = new Set(state.liabilities.flatMap((l) => l.installments.map((i) => i.id)));
      for (const i of op.liability.installments) {
        if (ids.has(i.id)) throw new Error("Rata già presente");
        ids.add(i.id);
        checkReferences(state, i.accountId, i.fundId);
      }
      state.liabilities.push(op.liability);
      break;
    }
    case "createRecurring":
      if (state.recurringRules.some((r) => r.id === op.rule.id))
        throw new Error("Ricorrenza già presente");
      checkReferences(state, op.rule.accountId, op.rule.fundId);
      if (op.rule.firstDate < state.startDate)
        throw new Error("Indica la prima scadenza dalla data di partenza");
      state.recurringRules.push(op.rule);
      break;
    case "completeSetup": {
      if (!state.accounts.some((a) => !a.archived)) throw new Error("Inserisci almeno un conto");
      if (state.startDate > today) throw new Error("Data di partenza futura");
      const t = persistentAvailability(state, today);
      if (t.operatingFreeCents < 0 || t.reserveFreeCents < 0)
        throw new Error("Impegni senza copertura");
      state.onboarding = "complete";
      break;
    }
    case "recordMovement":
      recordMovement(state, op.movement, today);
      break;
    case "allocateFund": {
      if (!state.funds.some((f) => f.id === op.fundId && !f.archived))
        throw new Error("Fondo non trovato");
      if (op.date < state.startDate || op.date > today)
        throw new Error("Data allocazione fuori periodo");
      if (
        op.amountCents < 0 &&
        BigInt(persistentFundBalanceCents(state, op.fundId)) + BigInt(op.amountCents) < 0n
      )
        throw new Error("Saldo fondo insufficiente");
      state.fundEntries.push({
        id: `${command.id}:allocation`,
        fundId: op.fundId,
        movementId: null,
        date: op.date,
        amountCents: op.amountCents,
        kind: op.amountCents > 0 ? "allocation" : "release",
      });
      assertCoverage(state, today);
      break;
    }
    case "reconcile": {
      checkReferences(state, op.accountId, null);
      const registeredCents = accountBalanceCents(state, op.accountId);
      state.snapshots.push({
        id: command.id,
        accountId: op.accountId,
        date: today,
        registeredCents,
        observedCents: op.observedCents,
        reason: op.reason,
        movementIds: activeMovements(state)
          .filter((m) => m.accountId === op.accountId || m.destinationId === op.accountId)
          .map((m) => m.id),
      });
      assertCoverage(state, today);
      break;
    }
    case "requestReserveTransfer": {
      const source = checkReferences(state, op.accountId, null);
      const destination = checkReferences(state, op.destinationId, null);
      if (source.role !== "riserva" || destination.role !== "operativo")
        throw new Error("Il prelievo deve andare dalla riserva a un conto operativo");
      if (state.reserveTransfers.some((t) => t.id === op.transferId))
        throw new Error("Prelievo già presente");
      if (op.expectedDate && op.expectedDate < today) throw new Error("Data prevista nel passato");
      state.reserveTransfers.push({
        id: op.transferId,
        accountId: source.id,
        destinationId: destination.id,
        amountCents: op.amountCents,
        requestedDate: today,
        expectedDate: op.expectedDate,
        sentDate: null,
        receivedDate: null,
        status: "requested",
      });
      assertCoverage(state, today);
      break;
    }
    case "advanceReserveTransfer": {
      const transfer = state.reserveTransfers.find((t) => t.id === op.transferId);
      if (!transfer) throw new Error("Prelievo non trovato");
      if (op.action === "send" && transfer.status === "requested") {
        if (today < transfer.requestedDate) throw new Error("Data invio incoerente");
        transfer.status = "in_transit";
        transfer.sentDate = today;
      } else if (op.action === "receive" && transfer.status === "in_transit") {
        if (today < transfer.sentDate!) throw new Error("Data ricezione incoerente");
        transfer.status = "received";
        transfer.receivedDate = today;
      } else if (op.action === "cancel" && transfer.status === "requested")
        transfer.status = "cancelled";
      else throw new Error("Transizione del prelievo non valida");
      assertCoverage(state, today);
      break;
    }
    case "correctMovement": {
      const original = state.movements.find((m) => m.id === op.movementId);
      if (!original) throw new Error("Movimento non trovato");
      if (state.corrections.some((c) => c.movementId === original.id))
        throw new Error("Movimento già stornato");
      if (state.snapshots.some((s) => s.movementIds.includes(original.id)))
        throw new Error("Movimento già riconciliato: registra una rettifica del saldo");
      if (
        op.replacement &&
        (op.replacement.id === original.id ||
          state.movements.some((m) => m.id === op.replacement!.id))
      )
        throw new Error("La sostituzione richiede un nuovo identificativo");
      state.corrections.push({
        id: command.id,
        movementId: original.id,
        replacementId: op.replacement?.id ?? null,
        reason: op.reason,
        date: today,
      });
      const use = state.fundEntries.find((e) => e.movementId === original.id && e.kind === "use");
      if (use)
        state.fundEntries.push({
          id: `${command.id}:reversal`,
          fundId: use.fundId,
          movementId: original.id,
          date: today,
          amountCents: -use.amountCents,
          kind: "reversal",
        });
      if (op.replacement) recordMovement(state, op.replacement, today);
      assertCoverage(state, today);
      break;
    }
  }

  state.version += 1;
  state.receipts.push({ id: command.id, payload, version: state.version });
  return workspaceSchema.parse(state);
}
export function applySetupCommand(
  workspace: PersistentWorkspace,
  input: unknown,
  actorId: string,
): PersistentWorkspace {
  // Compatibility entry point for setup-only callers; never accepts movements.
  return applyFinanceCommand(
    workspace,
    setupCommandSchema.parse(input),
    actorId,
    workspace.startDate,
  );
}
