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
export const fundSchema = fundInputSchema.extend({
  archived: z.boolean().default(false),
  createdDate: dateSchema.optional(),
});
const contributionPlanSchema = z
  .object({
    id,
    amountCents: centsSchema.positive(),
    frequency: z.enum(["weekly", "monthly"]),
    firstDate: dateSchema,
  })
  .strict();
const contributionRuleSchema = contributionPlanSchema.extend({
  fundId: id,
  active: z.boolean(),
  createdDate: dateSchema,
  createdVersion: z.number().int().nonnegative(),
  throughDate: dateSchema.nullable(),
});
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
    archived: z.boolean().optional(),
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
    archived: z.boolean().optional(),
    endedOn: dateSchema.optional(),
    replacesId: id.optional(),
    description: z.string().trim().min(1).max(200),
    amountCents: centsSchema.positive(),
    accountId: id,
    cardId: id.nullable().optional(),
    fundId: id.nullable(),
    firstDate: dateSchema,
    frequency: z.enum(["monthly", "yearly"]),
  })
  .strict();
export const creditCardSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(120),
    accountId: id,
    closingDay: z.number().int().min(1).max(31),
    paymentDay: z.number().int().min(1).max(31),
    active: z.boolean(),
  })
  .strict();
export const topUpRuleSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(120),
    accountId: id,
    destinationId: id,
    targetCents: centsSchema.positive(),
    minimumCents: centsSchema.positive(),
    firstDate: dateSchema,
    frequency: z.enum(["weekly", "monthly"]),
    active: z.boolean(),
  })
  .strict();
const cardPurchaseSchema = z
  .object({
    id,
    cardId: id,
    date: dateSchema,
    description: z.string().trim().min(1).max(200),
    amountCents: centsSchema.positive(),
    fundId: id.nullable(),
    closingDate: dateSchema,
    dueDate: dateSchema,
    recurringId: id.nullable(),
    occurrenceDate: dateSchema.nullable(),
    origin: z.enum(["purchase", "opening"]),
    openingPeriod: z.enum(["closed", "current"]).optional(),
    voidedAt: dateSchema.nullable(),
    voidReason: z.string().trim().min(1).max(500).nullable(),
  })
  .strict();
const cardSettlementSchema = z
  .object({
    id,
    cardId: id,
    accountId: id,
    date: dateSchema,
    dueDate: dateSchema,
    amountCents: centsSchema.positive(),
    purchaseIds: z.array(id).min(1),
    voidedAt: dateSchema.nullable(),
    voidReason: z.string().trim().min(1).max(500).nullable(),
  })
  .strict();
const topUpTransferSchema = z
  .object({
    id,
    ruleId: id,
    occurrenceDate: dateSchema,
    accountId: id,
    destinationId: id,
    amountCents: centsSchema.positive(),
    sentDate: dateSchema,
    receivedDate: dateSchema.nullable(),
    status: z.enum(["in_transit", "received", "voided"]),
    voidReason: z.string().trim().min(1).max(500).nullable(),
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
    movements: z
      .array(
        movementSchema
          .extend({
            fundTransfer: z
              .object({ fundId: id, alreadyAllocatedCents: centsSchema.nonnegative() })
              .strict()
              .optional(),
          })
          .strict(),
      )
      .default([]),
    creditCards: z.array(creditCardSchema).default([]),
    cardPurchases: z.array(cardPurchaseSchema).default([]),
    cardSettlements: z.array(cardSettlementSchema).default([]),
    topUpRules: z.array(topUpRuleSchema).default([]),
    fundContributionRules: z.array(contributionRuleSchema).default([]),
    topUpTransfers: z.array(topUpTransferSchema).default([]),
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
            contributionRuleId: id.optional(),
            scheduledDate: dateSchema.optional(),
            role: role.optional(),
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
          contributionPlan: contributionPlanSchema.nullable().optional(),
        })
        .strict(),
      z
        .object({
          type: z.literal("updateSetupFund"),
          fund: fundInputSchema,
          openingAmountCents: centsSchema.nonnegative(),
          openingEntryId: id,
          contributionPlan: contributionPlanSchema.nullable().optional(),
        })
        .strict(),
      z.object({ type: z.literal("removeSetupFund"), fundId: id }).strict(),
      z.object({ type: z.literal("allocateOpening"), entry: openingEntrySchema }).strict(),
      z
        .object({
          type: z.literal("createLiability"),
          liability: liabilitySchema.omit({ archived: true }),
        })
        .strict(),
      z
        .object({
          type: z.literal("updateSetupLiability"),
          liability: liabilitySchema.omit({ archived: true }),
        })
        .strict(),
      z.object({ type: z.literal("removeSetupLiability"), liabilityId: id }).strict(),
      z
        .object({
          type: z.literal("createRecurring"),
          rule: recurringSchema.omit({ archived: true, endedOn: true, replacesId: true }),
        })
        .strict(),
      z
        .object({
          type: z.literal("updateSetupRecurring"),
          rule: recurringSchema.omit({ archived: true, endedOn: true, replacesId: true }),
        })
        .strict(),
      z.object({ type: z.literal("removeSetupRecurring"), recurringId: id }).strict(),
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
    z.object({ type: z.literal("addAccount"), account: accountInputSchema }).strict(),
    z.object({ type: z.literal("editAccount"), account: accountInputSchema }).strict(),
    z.object({ type: z.literal("archiveAccount"), accountId: id }).strict(),
    z
      .object({
        type: z.literal("addFund"),
        fund: fundInputSchema,
        initialAmountCents: centsSchema.nonnegative(),
        contributionPlan: contributionPlanSchema.nullable().optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal("editFund"),
        fund: fundInputSchema,
        contributionPlan: contributionPlanSchema.nullable().optional(),
      })
      .strict(),
    z.object({ type: z.literal("archiveFund"), fundId: id }).strict(),
    z
      .object({
        type: z.literal("addLiability"),
        liability: liabilitySchema.omit({ archived: true }),
      })
      .strict(),
    z
      .object({
        type: z.literal("editLiability"),
        liability: liabilitySchema.omit({ archived: true }),
      })
      .strict(),
    z.object({ type: z.literal("archiveLiability"), liabilityId: id }).strict(),
    z
      .object({
        type: z.literal("addRecurring"),
        rule: recurringSchema.omit({ archived: true, endedOn: true, replacesId: true }),
      })
      .strict(),
    z
      .object({
        type: z.literal("reviseRecurring"),
        previousId: id,
        rule: recurringSchema.omit({ archived: true, endedOn: true, replacesId: true }),
      })
      .strict(),
    z.object({ type: z.literal("stopRecurring"), recurringId: id }).strict(),
    z
      .object({
        type: z.literal("setFundContribution"),
        fundId: id,
        plan: contributionPlanSchema.nullable(),
      })
      .strict(),
    z.object({ type: z.literal("accrueFundContributions") }).strict(),
    z
      .object({
        type: z.literal("saveCreditCard"),
        card: creditCardSchema,
        openingDebt: z
          .object({ id, amountCents: centsSchema.positive(), dueDate: dateSchema })
          .strict()
          .nullable(),
        openingDebts: z
          .array(
            z
              .object({
                id,
                amountCents: centsSchema.positive(),
                dueDate: dateSchema,
                period: z.enum(["closed", "current"]),
              })
              .strict(),
          )
          .max(2)
          .optional(),
      })
      .strict(),
    z.object({ type: z.literal("saveTopUpRule"), rule: topUpRuleSchema }).strict(),
    z
      .object({
        type: z.literal("recordCardPurchase"),
        purchase: z
          .object({
            id,
            cardId: id,
            date: dateSchema,
            description: z.string().trim().min(1).max(200),
            amountCents: centsSchema.positive(),
            fundId: id.nullable(),
            recurringId: id.nullable(),
            occurrenceDate: dateSchema.nullable(),
          })
          .strict(),
      })
      .strict(),
    z
      .object({
        type: z.literal("settleCreditCard"),
        settlementId: id,
        cardId: id,
        dueDate: dateSchema,
        date: dateSchema,
        amountCents: centsSchema.positive(),
      })
      .strict(),
    z
      .object({
        type: z.literal("voidCardPurchase"),
        purchaseId: id,
        reason: z.string().trim().min(1).max(500),
      })
      .strict(),
    z
      .object({
        type: z.literal("voidCardSettlement"),
        settlementId: id,
        reason: z.string().trim().min(1).max(500),
      })
      .strict(),
    z
      .object({
        type: z.literal("startTopUp"),
        transferId: id,
        ruleId: id,
        occurrenceDate: dateSchema,
        date: dateSchema,
        amountCents: centsSchema.positive(),
        received: z.boolean(),
      })
      .strict(),
    z.object({ type: z.literal("receiveTopUp"), transferId: id, date: dateSchema }).strict(),
    z
      .object({
        type: z.literal("voidTopUp"),
        transferId: id,
        reason: z.string().trim().min(1).max(500),
      })
      .strict(),
    z.object({ type: z.literal("recordMovement"), movement: movementSchema }).strict(),
    z
      .object({
        type: z.literal("transferAndAllocateFund"),
        movementId: id,
        accountId: id,
        destinationId: id,
        fundId: id,
        amountCents: centsSchema.positive(),
        alreadyAllocatedCents: centsSchema.nonnegative(),
      })
      .strict(),
    z
      .object({
        type: z.literal("allocateFund"),
        fundId: id,
        role: role.optional(),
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
      BigInt(account.openingBalanceCents) -
        state.cardSettlements
          .filter((t) => t.accountId === accountId && !t.voidedAt)
          .reduce((sum, t) => sum + BigInt(t.amountCents), 0n) +
        state.topUpTransfers
          .filter((t) => t.status !== "voided")
          .reduce(
            (sum, t) =>
              sum -
              (t.accountId === accountId ? BigInt(t.amountCents) : 0n) +
              (t.destinationId === accountId && t.status === "received"
                ? BigInt(t.amountCents)
                : 0n),
            0n,
          ) +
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
// Legacy entries belong to the fund's original group. Explicit roles preserve
// partial coverage transfers without changing metadata or historical entries.
export function persistentFundBalanceCents(
  state: PersistentWorkspace,
  fundId: string,
  group?: "operativo" | "riserva",
): number {
  const fund = state.funds.find((f) => f.id === fundId && !f.archived);
  if (!fund) throw new Error("Fondo non trovato");
  return safeNumber(
    state.openingEntries
      .filter((e) => e.fundId === fundId && (!group || fund.role === group))
      .reduce((s, e) => s + BigInt(e.amountCents), 0n) +
      state.fundEntries
        .filter((e) => e.fundId === fundId && (!group || (e.role ?? fund.role) === group))
        .reduce((s, e) => s + BigInt(e.amountCents), 0n),
  );
}
export function fundSupportsGroup(
  state: PersistentWorkspace,
  fundId: string,
  group: "operativo" | "riserva",
) {
  const fund = state.funds.find((f) => f.id === fundId && !f.archived);
  return Boolean(
    fund &&
    (fund.role === group || state.fundEntries.some((e) => e.fundId === fundId && e.role === group)),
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
export function recurringDates(
  firstDate: string,
  from: string,
  to: string,
  frequency: "monthly" | "yearly" = "monthly",
  endedOn?: string,
): string[] {
  if (endedOn) {
    dateSchema.parse(endedOn);
    if (to > endedOn) to = endedOn;
  }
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
  const step = frequency === "yearly" ? 12 : 1;
  for (let i = Math.floor(offset / step) * step; ; i += step) {
    const date = monthlyDate(firstDate, i);
    if (date > to) break;
    if (date >= from) dates.push(date);
  }
  return dates;
}
export function creditCardCycle(
  card: Pick<z.infer<typeof creditCardSchema>, "closingDay" | "paymentDay">,
  date: string,
) {
  dateSchema.parse(date);
  let closingDate = monthlyDate(
    `${date.slice(0, 7)}-${String(card.closingDay).padStart(2, "0")}`,
    0,
  );
  if (date > closingDate)
    closingDate = monthlyDate(`${date.slice(0, 7)}-${String(card.closingDay).padStart(2, "0")}`, 1);
  const dueDate = monthlyDate(
    `${closingDate.slice(0, 7)}-${String(card.paymentDay).padStart(2, "0")}`,
    1,
  );
  return { closingDate: dateSchema.parse(closingDate), dueDate: dateSchema.parse(dueDate) };
}
export function pendingCardPurchases(state: PersistentWorkspace) {
  const paid = new Set(
    state.cardSettlements.filter((s) => !s.voidedAt).flatMap((s) => s.purchaseIds),
  );
  return state.cardPurchases.filter((p) => !p.voidedAt && !paid.has(p.id));
}
export function creditCardStatements(state: PersistentWorkspace) {
  const result = new Map<
    string,
    {
      cardId: string;
      accountId: string;
      dueDate: string;
      closingDate: string;
      amountCents: number;
      purchaseIds: string[];
    }
  >();
  for (const p of pendingCardPurchases(state)) {
    const card = state.creditCards.find((c) => c.id === p.cardId);
    if (!card) throw new Error("Carta non trovata");
    const key = `${p.cardId}:${p.dueDate}`;
    const group = result.get(key) ?? {
      cardId: p.cardId,
      accountId: card.accountId,
      dueDate: p.dueDate,
      closingDate: p.closingDate,
      amountCents: 0,
      purchaseIds: [],
    };
    group.amountCents = safeNumber(BigInt(group.amountCents) + BigInt(p.amountCents));
    group.purchaseIds.push(p.id);
    if (p.closingDate > group.closingDate) group.closingDate = p.closingDate;
    result.set(key, group);
  }
  return [...result.values()].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
export function nextFundContributionDate(
  rule: PersistentWorkspace["fundContributionRules"][number],
): string {
  if (!rule.throughDate) return rule.firstDate;
  if (rule.frequency === "monthly") {
    const offset =
      (Number(rule.throughDate.slice(0, 4)) - Number(rule.firstDate.slice(0, 4))) * 12 +
      Number(rule.throughDate.slice(5, 7)) -
      Number(rule.firstDate.slice(5, 7)) +
      1;
    return dateSchema.parse(monthlyDate(rule.firstDate, offset));
  }
  const date = new Date(`${rule.throughDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 7);
  return dateSchema.parse(date.toISOString().slice(0, 10));
}
export function fundContributionStatus(state: PersistentWorkspace, today: string) {
  dateSchema.parse(today);
  return (state.fundContributionRules ?? [])
    .filter((r) => r.active && state.funds.some((f) => f.id === r.fundId && !f.archived))
    .map((rule) => {
      const nextDate = nextFundContributionDate(rule);
      let pendingCount = 0;
      if (nextDate <= today) {
        if (rule.frequency === "weekly")
          pendingCount =
            Math.floor(
              (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${nextDate}T12:00:00Z`)) / 604800000,
            ) + 1;
        else {
          const offset =
            (Number(today.slice(0, 4)) - Number(rule.firstDate.slice(0, 4))) * 12 +
            Number(today.slice(5, 7)) -
            Number(rule.firstDate.slice(5, 7));
          const firstOffset =
            (Number(nextDate.slice(0, 4)) - Number(rule.firstDate.slice(0, 4))) * 12 +
            Number(nextDate.slice(5, 7)) -
            Number(rule.firstDate.slice(5, 7));
          pendingCount =
            offset - firstOffset + 1 - (monthlyDate(rule.firstDate, offset) > today ? 1 : 0);
        }
      }
      return { rule, nextDate, pendingCount };
    });
}
export function hasFundContributionsToAccrue(state: PersistentWorkspace, today: string): boolean {
  if (state.onboarding !== "complete") return false;
  const available = persistentAvailability(state, today);
  return fundContributionStatus(state, today).some(({ rule, pendingCount }) => {
    const fund = state.funds.find((f) => f.id === rule.fundId)!;
    return (
      pendingCount > 0 &&
      (fund.role === "operativo" ? available.operatingFreeCents : available.reserveFreeCents) >=
        rule.amountCents
    );
  });
}
function configureFundContribution(
  state: PersistentWorkspace,
  fundId: string,
  plan: z.infer<typeof contributionPlanSchema> | null,
  today: string,
) {
  if (!state.funds.some((f) => f.id === fundId && !f.archived))
    throw new Error("Salvadanaio non trovato");
  const current = state.fundContributionRules.find((r) => r.fundId === fundId && r.active);
  if (
    plan &&
    current?.id === plan.id &&
    current.amountCents === plan.amountCents &&
    current.frequency === plan.frequency &&
    current.firstDate === plan.firstDate
  )
    return;
  if (plan) {
    if (state.fundContributionRules.some((r) => r.id === plan.id))
      throw new Error("Per modificare una quota crea un nuovo piano");
    if (plan.firstDate < (state.onboarding === "draft" ? state.startDate : today))
      throw new Error("La prima quota del nuovo piano non può precedere la data consentita");
  }
  for (const rule of state.fundContributionRules.filter((r) => r.fundId === fundId && r.active))
    rule.active = false;
  if (plan)
    state.fundContributionRules.push({
      ...plan,
      fundId,
      active: true,
      createdDate: today,
      createdVersion: state.version,
      throughDate: null,
    });
}
function accrueFundContributions(state: PersistentWorkspace, today: string): number {
  if (state.onboarding !== "complete") return 0;
  let count = 0;
  const entries = new Set(state.fundEntries.map((e) => e.id));
  while (count < 25) {
    const available = persistentAvailability(state, today);
    const candidates = fundContributionStatus(state, today)
      .filter(({ rule, pendingCount }) => {
        const fund = state.funds.find((f) => f.id === rule.fundId)!;
        return (
          pendingCount > 0 &&
          (fund.role === "operativo" ? available.operatingFreeCents : available.reserveFreeCents) >=
            rule.amountCents
        );
      })
      .sort(
        (a, b) =>
          a.nextDate.localeCompare(b.nextDate) ||
          a.rule.createdVersion - b.rule.createdVersion ||
          a.rule.id.localeCompare(b.rule.id),
      );
    const candidate = candidates[0];
    if (!candidate) break;
    const { rule, nextDate } = candidate;
    const entryId = `auto:${rule.id}:${nextDate}`;
    if (entries.has(entryId))
      throw new Error("Quota automatica già registrata: ricarica lo spazio");
    state.fundEntries.push({
      id: entryId,
      fundId: rule.fundId,
      movementId: null,
      amountCents: rule.amountCents,
      date: today,
      kind: "allocation",
      contributionRuleId: rule.id,
      scheduledDate: nextDate,
    });
    entries.add(entryId);
    rule.throughDate = nextDate;
    count += 1;
  }
  return count;
}

export function liabilityBalances(state: PersistentWorkspace) {
  const paid = new Set(
    activeMovements(state)
      .map((m) => m.installmentId)
      .filter((id): id is string => id !== null),
  );
  return state.liabilities
    .filter((l) => !l.archived)
    .map((liability) => {
      const installments = [...liability.installments]
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id))
        .map((installment) => ({ ...installment, paid: paid.has(installment.id) }));
      const remaining = installments.filter((i) => !i.paid);
      return {
        liability,
        installments,
        remainingCount: remaining.length,
        next: remaining[0] ?? null,
        outstandingCents: safeNumber(remaining.reduce((sum, i) => sum + BigInt(i.amountCents), 0n)),
      };
    });
}
export function creditCardBalances(state: PersistentWorkspace) {
  const statements = creditCardStatements(state);
  return state.creditCards.map((card) => {
    const pending = statements.filter((s) => s.cardId === card.id);
    return {
      card,
      statements: pending,
      unpaidCents: safeNumber(pending.reduce((sum, s) => sum + BigInt(s.amountCents), 0n)),
    };
  });
}
function topUpDates(rule: z.infer<typeof topUpRuleSchema>, today: string) {
  if (today < rule.firstDate) return { latest: null, next: rule.firstDate };
  if (rule.frequency === "monthly") {
    const offset =
      (Number(today.slice(0, 4)) - Number(rule.firstDate.slice(0, 4))) * 12 +
      Number(today.slice(5, 7)) -
      Number(rule.firstDate.slice(5, 7));
    const candidate = monthlyDate(rule.firstDate, offset);
    const index = candidate > today ? offset - 1 : offset;
    return {
      latest: index >= 0 ? monthlyDate(rule.firstDate, index) : null,
      next: monthlyDate(rule.firstDate, index + 1),
    };
  }
  const days = Math.floor(
    (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${rule.firstDate}T12:00:00Z`)) / 86400000,
  );
  const latest = new Date(`${rule.firstDate}T12:00:00Z`);
  latest.setUTCDate(latest.getUTCDate() + Math.floor(days / 7) * 7);
  const next = new Date(latest);
  next.setUTCDate(next.getUTCDate() + 7);
  return { latest: latest.toISOString().slice(0, 10), next: next.toISOString().slice(0, 10) };
}
export function topUpPreview(
  state: PersistentWorkspace,
  rule: z.infer<typeof topUpRuleSchema>,
  today: string,
) {
  dateSchema.parse(today);
  const dates = topUpDates(rule, today);
  const processed =
    dates.latest &&
    state.topUpTransfers.some(
      (t) => t.ruleId === rule.id && t.occurrenceDate === dates.latest && t.status !== "voided",
    );
  const occurrenceDate = dates.latest && !processed ? dates.latest : dates.next;
  const inTransit = state.topUpTransfers
    .filter((t) => t.destinationId === rule.destinationId && t.status === "in_transit")
    .reduce((s, t) => s + BigInt(t.amountCents), 0n);
  const deficit =
    BigInt(rule.targetCents) - BigInt(accountBalanceCents(state, rule.destinationId)) - inTransit;
  return {
    ruleId: rule.id,
    occurrenceDate,
    amountCents: rule.active && deficit >= BigInt(rule.minimumCents) ? safeNumber(deficit) : 0,
  };
}
export function paymentAccountForecast(state: PersistentWorkspace, today: string) {
  dateSchema.parse(today);
  const end = new Date(`${today}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 29);
  const until = end.toISOString().slice(0, 10);
  const totals = new Map<string, bigint>();
  const add = (id: string, value: number) => totals.set(id, (totals.get(id) ?? 0n) + BigInt(value));
  const movements = activeMovements(state);
  for (const statement of creditCardStatements(state))
    if (statement.dueDate <= until) add(statement.accountId, statement.amountCents);
  for (const rule of state.topUpRules.filter((r) => r.active)) {
    const p = topUpPreview(state, rule, today);
    if (p.occurrenceDate <= until) add(rule.accountId, p.amountCents);
  }
  for (const installment of state.liabilities
    .filter((l) => !l.archived)
    .flatMap((l) => l.installments))
    if (installment.dueDate <= until && !movements.some((m) => m.installmentId === installment.id))
      add(installment.accountId, installment.amountCents);
  for (const rule of state.recurringRules.filter((r) => !r.archived))
    for (const occurrence of recurringDates(
      rule.firstDate,
      today,
      until,
      rule.frequency,
      rule.endedOn,
    ))
      if (
        !movements.some((m) => m.recurringId === rule.id && m.occurrenceDate === occurrence) &&
        !state.cardPurchases.some(
          (p) => !p.voidedAt && p.recurringId === rule.id && p.occurrenceDate === occurrence,
        )
      ) {
        const card = rule.cardId ? state.creditCards.find((c) => c.id === rule.cardId) : undefined;
        const debitDate = card ? creditCardCycle(card, occurrence).dueDate : occurrence;
        if (debitDate <= until) add(rule.accountId, rule.amountCents);
      }
  return [...totals]
    .filter(([, amount]) => amount > 0n)
    .map(([accountId, amount]) => {
      const balanceCents = accountBalanceCents(state, accountId);
      return {
        accountId,
        balanceCents,
        outflowCents: safeNumber(amount),
        projectedCents: safeNumber(BigInt(balanceCents) - amount),
      };
    });
}
// All remaining installments are committed. Only uncovered recurring expenses in
// the next 30 calendar days are committed. Allocate shared fund coverage once,
// chronologically, including installment reservations before recurring expenses.
export function persistentAvailability(state: PersistentWorkspace, today: string) {
  dateSchema.parse(today);
  const end = new Date(`${today}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 29);
  const movements = activeMovements(state);
  const cover = new Map<string, number>(
    state.funds
      .filter((f) => !f.archived)
      .flatMap((f) =>
        (["operativo", "riserva"] as const).map(
          (group) => [`${f.id}:${group}`, persistentFundBalanceCents(state, f.id, group)] as const,
        ),
      ),
  );
  const assets = { operativo: 0n, riserva: 0n };
  const funds = { operativo: 0n, riserva: 0n };
  const uncovered = { operativo: 0n, riserva: 0n };
  for (const a of state.accounts.filter((a) => !a.archived))
    assets[a.role] += BigInt(accountBalanceCents(state, a.id));
  for (const f of state.funds.filter((f) => !f.archived))
    for (const group of ["operativo", "riserva"] as const)
      funds[group] += BigInt(cover.get(`${f.id}:${group}`) ?? 0);
  const installments = state.liabilities
    .filter((l) => !l.archived)
    .flatMap((l) => l.installments)
    .filter((i) => !movements.some((m) => m.installmentId === i.id));
  const recurring = state.recurringRules
    .filter((r) => !r.archived)
    .flatMap((rule) =>
      recurringDates(
        rule.firstDate,
        today,
        end.toISOString().slice(0, 10),
        rule.frequency,
        rule.endedOn,
      )
        .filter(
          (date) =>
            !movements.some((m) => m.recurringId === rule.id && m.occurrenceDate === date) &&
            !state.cardPurchases.some(
              (p) => !p.voidedAt && p.recurringId === rule.id && p.occurrenceDate === date,
            ),
        )
        .map((date) => ({ ...rule, dueDate: date })),
    );
  for (const item of [
    ...installments.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    ...recurring.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
  ]) {
    const account = state.accounts.find((a) => a.id === item.accountId && !a.archived);
    if (!account) throw new Error("Conto dell’impegno non trovato");
    const key = `${item.fundId}:${account.role}`;
    const available = item.fundId ? (cover.get(key) ?? 0) : 0;
    const covered = Math.min(item.amountCents, available);
    if (item.fundId) cover.set(key, available - covered);
    uncovered[account.role] += BigInt(item.amountCents - covered);
  }
  const inTransit = state.reserveTransfers
    .filter((t) => t.status === "in_transit")
    .reduce((sum, t) => sum + BigInt(t.amountCents), 0n);
  assets.riserva += inTransit;
  const holds = state.reserveTransfers
    .filter((t) => t.status === "requested" || t.status === "in_transit")
    .reduce((sum, t) => sum + BigInt(t.amountCents), 0n);
  const cardDebt = pendingCardPurchases(state).reduce((sum, p) => sum + BigInt(p.amountCents), 0n);
  uncovered.operativo += cardDebt;
  const topUpTransit = state.topUpTransfers
    .filter((t) => t.status === "in_transit")
    .reduce((sum, t) => sum + BigInt(t.amountCents), 0n);
  assets.operativo += topUpTransit;
  const installmentDebt = installments.reduce((s, i) => s + BigInt(i.amountCents), 0n);
  const debt = installmentDebt + cardDebt;
  return {
    operatingFreeCents: safeNumber(assets.operativo - funds.operativo - uncovered.operativo),
    reserveFreeCents: safeNumber(assets.riserva - funds.riserva - uncovered.riserva - holds),
    netWorthCents: safeNumber(assets.operativo + assets.riserva - debt),
    debtCents: safeNumber(debt),
    cardDebtCents: safeNumber(cardDebt),
    installmentDebtCents: safeNumber(installmentDebt),
    topUpInTransitCents: safeNumber(topUpTransit),
    inTransitCents: safeNumber(inTransit),
    reservedTransferCents: safeNumber(holds),
  };
}
function checkRecurringPayment(state: PersistentWorkspace, rule: z.infer<typeof recurringSchema>) {
  checkReferences(state, rule.accountId, rule.fundId);
  if (rule.cardId) {
    const card = state.creditCards.find((c) => c.id === rule.cardId);
    if (!card || !card.active) throw new Error("Scegli una carta attiva per la ricorrenza");
    if (card.accountId !== rule.accountId)
      throw new Error("Conto di addebito della carta non corrispondente");
  }
}
function checkReferences(state: PersistentWorkspace, accountId: string, fundId: string | null) {
  const account = state.accounts.find((a) => a.id === accountId && !a.archived);
  if (!account) throw new Error("Conto non trovato");
  if (fundId) {
    const fund = state.funds.find((f) => f.id === fundId && !f.archived);
    if (!fund || !fundSupportsGroup(state, fund.id, account.role))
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
  assertFinancialId(state, m.id);
  if (
    state.snapshots.some(
      (s) => (s.accountId === m.accountId || s.accountId === m.destinationId) && m.date < s.date,
    )
  )
    throw new Error("Movimento precedente all’ultima riconciliazione");
  const account = checkReferences(state, m.accountId, m.fundId);
  if (m.date < account.openingDate)
    throw new Error("Movimento precedente alla creazione del conto");
  const movementFund = state.funds.find((f) => f.id === m.fundId);
  if (movementFund?.createdDate && m.date < movementFund.createdDate)
    throw new Error("Movimento precedente alla creazione del salvadanaio");
  if (m.kind !== "expense" && (m.fundId || m.installmentId || m.recurringId || m.occurrenceDate))
    throw new Error("Collegamenti consentiti soltanto per le spese");
  if (m.kind === "transfer") {
    const dest = checkReferences(state, m.destinationId ?? "", null);
    if (m.date < dest.openingDate)
      throw new Error("Movimento precedente alla creazione del conto di destinazione");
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
  if (m.fundId && persistentFundBalanceCents(state, m.fundId, account.role) < m.amountCents)
    throw new Error("Saldo fondo insufficiente");
  if (m.installmentId) {
    const installment = state.liabilities
      .filter((l) => !l.archived)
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
    const rule = state.recurringRules.find((r) => r.id === m.recurringId && !r.archived);
    if (
      !rule ||
      Boolean(rule.cardId) ||
      rule.accountId !== m.accountId ||
      rule.fundId !== m.fundId ||
      !recurringDates(
        rule.firstDate,
        m.occurrenceDate!,
        m.occurrenceDate!,
        rule.frequency,
        rule.endedOn,
      ).length
    )
      throw new Error("Scadenza ricorrente non corrispondente");
    if (
      activeMovements(state).some(
        (t) => t.recurringId === m.recurringId && t.occurrenceDate === m.occurrenceDate,
      ) ||
      state.cardPurchases.some(
        (p) =>
          !p.voidedAt && p.recurringId === m.recurringId && p.occurrenceDate === m.occurrenceDate,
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
      ...(account.role !== movementFund?.role ? { role: account.role } : {}),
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
    for (const group of ["operativo", "riserva"] as const)
      if (persistentFundBalanceCents(state, f.id, group) < 0)
        throw new Error("Saldo salvadanaio insufficiente nel gruppo scelto");
  const t = persistentAvailability(state, today);
  if (t.operatingFreeCents < 0 || t.reserveFreeCents < 0)
    throw new Error("Impegni senza copertura");
}
function hasAccountHistory(state: PersistentWorkspace, accountId: string): boolean {
  return (
    state.movements.some((m) => m.accountId === accountId || m.destinationId === accountId) ||
    state.snapshots.some((s) => s.accountId === accountId) ||
    state.reserveTransfers.some(
      (t) => t.accountId === accountId || t.destinationId === accountId,
    ) ||
    state.cardSettlements.some((t) => t.accountId === accountId) ||
    state.topUpTransfers.some((t) => t.accountId === accountId || t.destinationId === accountId)
  );
}
function assertSetupCoverage(
  before: ReturnType<typeof persistentAvailability>,
  after: ReturnType<typeof persistentAvailability>,
) {
  // A draft or a rolling forecast may already be underfunded: permit corrections that improve it,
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
function assertFinancialId(state: PersistentWorkspace, id: string) {
  if (
    [
      ...state.movements,
      ...state.cardPurchases,
      ...state.cardSettlements,
      ...state.topUpTransfers,
    ].some((t) => t.id === id)
  )
    throw new Error("Identificativo di registrazione già presente");
}
function assertPaymentDate(
  state: PersistentWorkspace,
  date: string,
  today: string,
  accounts: string[],
) {
  if (date < state.startDate || date > today)
    throw new Error("Data della registrazione fuori periodo");
  if (
    accounts.some((id) => {
      const account = state.accounts.find((a) => a.id === id);
      return account !== undefined && account.openingDate > date;
    })
  )
    throw new Error("Registrazione precedente alla creazione del conto");
  if (state.snapshots.some((s) => accounts.includes(s.accountId) && date < s.date))
    throw new Error("Registrazione precedente all’ultima riconciliazione");
}
function assertNotReconciled(state: PersistentWorkspace, id: string) {
  if (state.snapshots.some((s) => s.movementIds.includes(id)))
    throw new Error("Registrazione già riconciliata: registra una rettifica del saldo");
}
function operatingAccount(state: PersistentWorkspace, id: string) {
  const account = checkReferences(state, id, null);
  if (account.role !== "operativo") throw new Error("Scegli un conto per le spese");
  return account;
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
  const isPaymentConfig =
    op.type === "saveCreditCard" ||
    op.type === "saveTopUpRule" ||
    op.type === "setFundContribution";
  if (!isSetup && !isPaymentConfig && state.onboarding !== "complete")
    throw new Error("Completa prima la configurazione");
  switch (op.type) {
    case "updateSetupStartDate": {
      if (op.startDate > today) throw new Error("La data di partenza non può essere futura");
      if (
        state.movements.length ||
        state.fundEntries.length ||
        state.snapshots.length ||
        state.corrections.length ||
        state.reserveTransfers.length ||
        state.cardPurchases.some((p) => p.origin !== "opening") ||
        state.cardSettlements.length ||
        state.topUpTransfers.length
      )
        throw new Error("Lo spazio ha uno storico: la data di partenza non può essere modificata");
      if (
        state.liabilities.some(
          (l) => !l.archived && l.installments.some((i) => i.dueDate < op.startDate),
        ) ||
        state.recurringRules.some((r) => !r.archived && r.firstDate < op.startDate) ||
        state.topUpRules.some((r) => r.firstDate < op.startDate) ||
        state.fundContributionRules.some((r) => r.active && r.firstDate < op.startDate) ||
        state.cardPurchases.some((p) => !p.voidedAt && p.dueDate < op.startDate)
      )
        throw new Error(
          "La nuova data supera una scadenza già inserita. Scegli una data precedente o uguale alla prima scadenza",
        );
      state.startDate = op.startDate;
      for (const account of state.accounts) account.openingDate = op.startDate;
      for (const entry of state.openingEntries) entry.date = op.startDate;
      for (const purchase of state.cardPurchases.filter((p) => p.origin === "opening")) {
        purchase.date = op.startDate;
        purchase.closingDate =
          purchase.openingPeriod === "current"
            ? creditCardCycle(
                state.creditCards.find((c) => c.id === purchase.cardId)!,
                op.startDate,
              ).closingDate
            : op.startDate;
        if (purchase.openingPeriod === "current" && purchase.dueDate <= purchase.closingDate)
          throw new Error("La nuova data supera la chiusura del periodo iniziale della carta");
      }
      break;
    }
    case "addAccount":
    case "createAccount":
      if (state.accounts.some((a) => a.id === op.account.id)) throw new Error("Conto già presente");
      if (op.account.openingDate !== (op.type === "addAccount" ? today : state.startDate))
        throw new Error(
          op.type === "addAccount"
            ? "Il saldo deve riferirsi alla data di inserimento del conto"
            : "Il saldo iniziale deve riferirsi alla data di partenza",
        );
      state.accounts.push({ ...op.account, archived: false });
      if (op.type === "addAccount") assertCoverage(state, today);
      break;
    case "editAccount":
    case "updateSetupAccount": {
      const index = state.accounts.findIndex((a) => a.id === op.account.id && !a.archived);
      if (index < 0) throw new Error("Conto non trovato");
      const previous = state.accounts[index]!;
      if (op.type === "editAccount") {
        if (
          op.account.openingDate !== previous.openingDate ||
          op.account.openingBalanceCents !== previous.openingBalanceCents ||
          op.account.role !== previous.role ||
          op.account.currency !== previous.currency
        )
          throw new Error(
            "Saldo iniziale, data e gruppo del conto non possono essere riscritti: usa una riconciliazione o un trasferimento",
          );
      } else if (op.account.openingDate !== state.startDate)
        throw new Error("Il saldo iniziale deve riferirsi alla data di partenza");
      if (
        (previous.role !== op.account.role ||
          previous.openingBalanceCents !== op.account.openingBalanceCents) &&
        hasAccountHistory(state, previous.id)
      )
        throw new Error(
          "Il conto ha uno storico: il saldo iniziale e il ruolo non possono essere riscritti",
        );
      if (
        op.account.role !== "operativo" &&
        (state.creditCards.some((c) => c.accountId === previous.id) ||
          state.topUpRules.some(
            (r) => r.accountId === previous.id || r.destinationId === previous.id,
          ))
      )
        throw new Error("Il conto è collegato a carte o reintegri operativi");
      const before = persistentAvailability(state, today);
      state.accounts[index] = { ...op.account, archived: false };
      for (const rule of state.recurringRules.filter(
        (r) => !r.archived && r.accountId === previous.id,
      ))
        checkReferences(state, previous.id, rule.fundId);
      for (const installment of state.liabilities
        .filter((l) => !l.archived)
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
    case "archiveAccount":
    case "removeSetupAccount": {
      const account = checkReferences(state, op.accountId, null);
      if (op.type === "archiveAccount" && accountBalanceCents(state, account.id) !== 0)
        throw new Error("Svuota il conto con un trasferimento prima di rimuoverlo");
      if (hasAccountHistory(state, account.id))
        throw new Error(
          "Il conto ha movimenti, verifiche o prelievi collegati e non può essere rimosso",
        );
      if (
        state.creditCards.some((c) => c.accountId === account.id) ||
        state.topUpRules.some(
          (r) => r.accountId === account.id || r.destinationId === account.id,
        ) ||
        state.recurringRules.some((r) => !r.archived && r.accountId === account.id) ||
        state.liabilities.some(
          (l) => !l.archived && l.installments.some((i) => i.accountId === account.id),
        )
      )
        throw new Error("Il conto ha rate o ricorrenze collegate e non può essere rimosso");
      const before = persistentAvailability(state, today);
      account.archived = true;
      assertSetupCoverage(before, persistentAvailability(state, today));
      break;
    }
    case "addFund": {
      if (state.funds.some((f) => f.id === op.fund.id)) throw new Error("Salvadanaio già presente");
      state.funds.push({ ...op.fund, archived: false, createdDate: today });
      if (op.initialAmountCents > 0)
        state.fundEntries.push({
          id: `${command.id}:allocation`,
          fundId: op.fund.id,
          movementId: null,
          date: today,
          amountCents: op.initialAmountCents,
          kind: "allocation",
        });
      if (op.contributionPlan !== undefined)
        configureFundContribution(state, op.fund.id, op.contributionPlan, today);
      assertCoverage(state, today);
      break;
    }
    case "editFund": {
      const fund = state.funds.find((f) => f.id === op.fund.id && !f.archived);
      if (!fund) throw new Error("Salvadanaio non trovato");
      if (fund.role !== op.fund.role)
        throw new Error(
          "Il gruppo del salvadanaio non può essere riscritto dopo la configurazione",
        );
      Object.assign(fund, op.fund);
      if (op.contributionPlan !== undefined)
        configureFundContribution(state, fund.id, op.contributionPlan, today);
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
      if (op.contributionPlan !== undefined)
        configureFundContribution(state, op.fund.id, op.contributionPlan, today);
      break;
    case "updateSetupFund": {
      const previous = state.funds.find((f) => f.id === op.fund.id && !f.archived);
      if (!previous) throw new Error("Salvadanaio non trovato");
      if (
        state.cardPurchases.some((p) => p.fundId === previous.id) ||
        state.movements.some(
          (m) => m.fundId === previous.id || m.fundTransfer?.fundId === previous.id,
        ) ||
        state.fundEntries.some((e) => e.fundId === previous.id)
      )
        throw new Error("Il salvadanaio ha uno storico e non può essere riscritto");
      const before = persistentAvailability(state, today);
      const previousBalance = persistentFundBalanceCents(state, previous.id);
      const previousRole = previous.role;
      Object.assign(previous, op.fund);
      for (const rule of state.recurringRules.filter(
        (r) => !r.archived && r.fundId === previous.id,
      ))
        checkReferences(state, rule.accountId, previous.id);
      for (const installment of state.liabilities
        .filter((l) => !l.archived)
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
      if (op.contributionPlan !== undefined)
        configureFundContribution(state, op.fund.id, op.contributionPlan, today);
      break;
    }
    case "archiveFund":
    case "removeSetupFund": {
      const fund = state.funds.find((f) => f.id === op.fundId && !f.archived);
      if (!fund) throw new Error("Salvadanaio non trovato");
      if (op.type === "archiveFund" && persistentFundBalanceCents(state, fund.id) !== 0)
        throw new Error("Libera il denaro del salvadanaio prima di rimuoverlo");
      if (
        state.cardPurchases.some((p) => p.fundId === fund.id) ||
        state.movements.some((m) => m.fundId === fund.id || m.fundTransfer?.fundId === fund.id) ||
        state.fundEntries.some((e) => e.fundId === fund.id) ||
        state.recurringRules.some((r) => !r.archived && r.fundId === fund.id) ||
        state.liabilities.some(
          (l) => !l.archived && l.installments.some((i) => i.fundId === fund.id),
        )
      )
        throw new Error(
          "Il salvadanaio ha rate, ricorrenze o movimenti collegati e non può essere rimosso",
        );
      fund.archived = true;
      for (const rule of state.fundContributionRules.filter((r) => r.fundId === fund.id))
        rule.active = false;
      break;
    }
    case "allocateOpening": {
      addOpeningEntry(state, op.entry);
      break;
    }
    case "editLiability": {
      const index = state.liabilities.findIndex((l) => l.id === op.liability.id && !l.archived);
      if (index < 0) throw new Error("Finanziamento non trovato");
      const previous = state.liabilities[index]!;
      const before = persistentAvailability(state, today);
      const referenced = new Set(state.movements.map((m) => m.installmentId).filter(Boolean));
      for (const original of previous.installments) {
        const revised = op.liability.installments.find((i) => i.id === original.id);
        if (referenced.has(original.id) && canonical(original) !== canonical(revised))
          throw new Error(
            "Le rate con pagamenti registrati non possono essere modificate o rimosse",
          );
      }
      const ids = new Set(
        state.liabilities
          .filter((l) => l.id !== previous.id)
          .flatMap((l) => l.installments.map((i) => i.id)),
      );
      for (const installment of op.liability.installments) {
        if (ids.has(installment.id)) throw new Error("Rata già presente");
        ids.add(installment.id);
        const original = previous.installments.find((i) => i.id === installment.id);
        if (canonical(original) !== canonical(installment) && installment.dueDate < today)
          throw new Error("Le rate nuove o modificate devono scadere da oggi in avanti");
        checkReferences(state, installment.accountId, installment.fundId);
      }
      state.liabilities[index] = { ...op.liability, archived: false };
      assertSetupCoverage(before, persistentAvailability(state, today));
      break;
    }
    case "archiveLiability": {
      const loan = state.liabilities.find((l) => l.id === op.liabilityId && !l.archived);
      if (!loan) throw new Error("Finanziamento non trovato");
      if (state.movements.some((m) => loan.installments.some((i) => i.id === m.installmentId)))
        throw new Error(
          "Il finanziamento ha pagamenti nello storico e non può essere rimosso; puoi modificare solo le rate future",
        );
      loan.archived = true;
      break;
    }
    case "updateSetupLiability":
    case "removeSetupLiability": {
      const liabilityId = op.type === "updateSetupLiability" ? op.liability.id : op.liabilityId;
      const index = state.liabilities.findIndex((l) => l.id === liabilityId && !l.archived);
      if (index < 0) throw new Error("Finanziamento non trovato");
      if (
        state.movements.length ||
        state.fundEntries.length ||
        state.snapshots.length ||
        state.corrections.length ||
        state.reserveTransfers.length ||
        state.cardPurchases.some((p) => p.origin !== "opening") ||
        state.cardSettlements.length ||
        state.topUpTransfers.length
      )
        throw new Error(
          "Lo spazio ha uno storico: il finanziamento non può essere modificato o eliminato",
        );
      if (op.type === "removeSetupLiability") {
        state.liabilities[index]!.archived = true;
        break;
      }
      const ids = new Set(
        state.liabilities
          .filter((l) => l.id !== liabilityId)
          .flatMap((l) => l.installments.map((i) => i.id)),
      );
      for (const installment of op.liability.installments) {
        if (ids.has(installment.id)) throw new Error("Rata già presente");
        ids.add(installment.id);
        if (installment.dueDate < state.startDate)
          throw new Error("Indica scadenze dalla data di partenza");
        checkReferences(state, installment.accountId, installment.fundId);
      }
      state.liabilities[index] = { ...op.liability, archived: false };
      break;
    }
    case "addLiability":
    case "createLiability": {
      if (state.liabilities.some((l) => l.id === op.liability.id))
        throw new Error("Finanziamento già presente");
      const ids = new Set(state.liabilities.flatMap((l) => l.installments.map((i) => i.id)));
      for (const i of op.liability.installments) {
        if (ids.has(i.id)) throw new Error("Rata già presente");
        ids.add(i.id);
        if (i.dueDate < (op.type === "addLiability" ? today : state.startDate))
          throw new Error("Le rate nuove devono scadere dalla data di inserimento");
        checkReferences(state, i.accountId, i.fundId);
      }
      state.liabilities.push({ ...op.liability, archived: false });
      if (op.type === "addLiability") assertCoverage(state, today);
      break;
    }
    case "reviseRecurring": {
      const previous = state.recurringRules.find(
        (r) => r.id === op.previousId && !r.archived && !r.endedOn,
      );
      if (!previous) throw new Error("Ricorrenza attiva non trovata");
      if (state.recurringRules.some((r) => r.id === op.rule.id))
        throw new Error("Usa un nuovo identificativo per la revisione della ricorrenza");
      if (op.rule.firstDate <= today)
        throw new Error(
          "La nuova ricorrenza deve partire da domani: le scadenze di oggi restano nel piano precedente",
        );
      checkRecurringPayment(state, op.rule);
      const before = persistentAvailability(state, today);
      previous.endedOn = today;
      state.recurringRules.push({ ...op.rule, archived: false, replacesId: previous.id });
      assertSetupCoverage(before, persistentAvailability(state, today));
      break;
    }
    case "stopRecurring": {
      const previous = state.recurringRules.find(
        (r) => r.id === op.recurringId && !r.archived && !r.endedOn,
      );
      if (!previous) throw new Error("Ricorrenza attiva non trovata");
      previous.endedOn = today;
      break;
    }
    case "updateSetupRecurring":
    case "removeSetupRecurring": {
      const recurringId = op.type === "updateSetupRecurring" ? op.rule.id : op.recurringId;
      const index = state.recurringRules.findIndex((r) => r.id === recurringId && !r.archived);
      if (index < 0) throw new Error("Ricorrenza non trovata");
      if (
        state.movements.length ||
        state.fundEntries.length ||
        state.snapshots.length ||
        state.corrections.length ||
        state.reserveTransfers.length ||
        state.cardPurchases.some((p) => p.origin !== "opening") ||
        state.cardSettlements.length ||
        state.topUpTransfers.length
      )
        throw new Error(
          "Lo spazio ha uno storico: la ricorrenza non può essere modificata o eliminata",
        );
      if (op.type === "removeSetupRecurring") {
        state.recurringRules[index]!.archived = true;
        break;
      }
      checkRecurringPayment(state, op.rule);
      if (op.rule.firstDate < state.startDate)
        throw new Error("Indica la prima scadenza dalla data di partenza");
      state.recurringRules[index] = { ...op.rule, archived: false };
      break;
    }
    case "addRecurring":
    case "createRecurring":
      if (state.recurringRules.some((r) => r.id === op.rule.id))
        throw new Error("Ricorrenza già presente");
      checkRecurringPayment(state, op.rule);
      if (op.rule.firstDate < (op.type === "addRecurring" ? today : state.startDate))
        throw new Error("Indica una prima scadenza dalla data di inserimento");
      state.recurringRules.push({ ...op.rule, archived: false });
      if (op.type === "addRecurring") assertCoverage(state, today);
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
    case "setFundContribution":
      configureFundContribution(state, op.fundId, op.plan, today);
      break;
    case "accrueFundContributions":
      break;
    case "saveCreditCard": {
      operatingAccount(state, op.card.accountId);
      if (op.openingDebt && op.openingDebts)
        throw new Error("Indica i debiti iniziali in un solo formato");
      const entries =
        op.openingDebts ??
        (op.openingDebt ? [{ ...op.openingDebt, period: "closed" as const }] : []);
      if (
        new Set(entries.map((e) => e.period)).size !== entries.length ||
        new Set(entries.map((e) => e.id)).size !== entries.length
      )
        throw new Error("Indica un solo importo per ciascun periodo iniziale della carta");
      const closedEntry = entries.find((e) => e.period === "closed");
      const currentEntry = entries.find((e) => e.period === "current");
      if (closedEntry && currentEntry && currentEntry.dueDate <= closedEntry.dueDate)
        throw new Error("Il periodo in corso deve essere addebitato dopo l’estratto già chiuso");
      const previous = state.creditCards.find((c) => c.id === op.card.id);
      if (previous) {
        if (
          previous.accountId !== op.card.accountId &&
          state.recurringRules.some((r) => !r.archived && r.cardId === previous.id)
        )
          throw new Error(
            "La carta è collegata a ricorrenze: cambia prima il loro metodo di pagamento",
          );
        if ((op.openingDebt || op.openingDebts !== undefined) && state.onboarding !== "draft")
          throw new Error("I debiti iniziali non possono essere riscritti dopo la configurazione");
        if (
          state.cardPurchases.some((p) => p.cardId === previous.id) &&
          state.onboarding === "complete" &&
          previous.accountId !== op.card.accountId
        )
          throw new Error("La carta ha uno storico: il conto di addebito non può essere cambiato");
        Object.assign(previous, op.card);
      } else state.creditCards.push(op.card);
      if (!previous || state.onboarding === "draft") {
        const existing = state.cardPurchases.filter(
          (p) => p.cardId === op.card.id && p.origin === "opening" && !p.voidedAt,
        );
        if (op.openingDebts === undefined && existing.some((p) => p.openingPeriod === "current"))
          throw new Error("Ricarica la pagina per gestire separatamente i due periodi della carta");
        for (const entry of entries) {
          if (entry.dueDate < state.startDate)
            throw new Error("Scadenza del debito precedente alla partenza");
          const closingDate =
            entry.period === "closed"
              ? state.startDate
              : creditCardCycle(op.card, state.startDate).closingDate;
          if (entry.period === "current" && entry.dueDate <= closingDate)
            throw new Error("L’addebito del periodo in corso deve seguire la sua chiusura");
          const opening = existing.find((p) => (p.openingPeriod ?? "closed") === entry.period);
          const description =
            entry.period === "closed"
              ? "Estratto già chiuso alla partenza"
              : "Spese del periodo in corso alla partenza";
          if (opening) {
            if (entry.id !== opening.id)
              throw new Error("Identificativo del debito iniziale non corrispondente");
            Object.assign(opening, {
              amountCents: entry.amountCents,
              dueDate: entry.dueDate,
              closingDate,
              description,
              openingPeriod: entry.period,
            });
          } else {
            assertFinancialId(state, entry.id);
            state.cardPurchases.push({
              id: entry.id,
              cardId: op.card.id,
              date: state.startDate,
              description,
              amountCents: entry.amountCents,
              fundId: null,
              closingDate,
              dueDate: entry.dueDate,
              recurringId: null,
              occurrenceDate: null,
              origin: "opening",
              openingPeriod: entry.period,
              voidedAt: null,
              voidReason: null,
            });
          }
        }
        for (const opening of existing)
          if (!entries.some((e) => e.id === opening.id)) {
            opening.voidedAt = today;
            opening.voidReason = "Correzione debito iniziale durante la configurazione";
          }
      }
      if (state.onboarding === "complete") assertCoverage(state, today);
      break;
    }
    case "saveTopUpRule": {
      operatingAccount(state, op.rule.accountId);
      operatingAccount(state, op.rule.destinationId);
      if (op.rule.accountId === op.rule.destinationId) throw new Error("Scegli due conti diversi");
      if (op.rule.firstDate < state.startDate)
        throw new Error("La prima ricarica deve partire dalla data iniziale");
      if (op.rule.minimumCents > op.rule.targetCents)
        throw new Error("La soglia minima supera il saldo obiettivo");
      if (
        op.rule.active &&
        state.topUpRules.some(
          (r) => r.id !== op.rule.id && r.active && r.destinationId === op.rule.destinationId,
        )
      )
        throw new Error("Esiste già un reintegro attivo per questo conto di destinazione");
      const previous = state.topUpRules.find((r) => r.id === op.rule.id);
      if (previous) {
        if (
          state.topUpTransfers.some((t) => t.ruleId === previous.id) &&
          (previous.accountId !== op.rule.accountId ||
            previous.destinationId !== op.rule.destinationId ||
            previous.firstDate !== op.rule.firstDate ||
            previous.frequency !== op.rule.frequency)
        )
          throw new Error(
            "Il reintegro ha uno storico: disattivalo e crea una nuova regola per cambiare conti o calendario",
          );
        Object.assign(previous, op.rule);
      } else state.topUpRules.push(op.rule);
      break;
    }
    case "recordCardPurchase": {
      const p = op.purchase;
      const card = state.creditCards.find((c) => c.id === p.cardId && c.active);
      if (!card) throw new Error("Carta non trovata o disattivata");
      checkReferences(state, card.accountId, p.fundId);
      assertFinancialId(state, p.id);
      if (p.date < state.startDate || p.date > today)
        throw new Error("Data dell’acquisto fuori periodo");
      const cycle = creditCardCycle(card, p.date);
      const openingCycle = state.cardPurchases.find(
        (item) =>
          item.cardId === card.id &&
          item.origin === "opening" &&
          item.openingPeriod === "current" &&
          !item.voidedAt &&
          item.closingDate === cycle.closingDate,
      );
      if (openingCycle) cycle.dueDate = openingCycle.dueDate;
      if (
        state.cardSettlements.some(
          (t) => t.cardId === card.id && t.dueDate === cycle.dueDate && !t.voidedAt,
        )
      )
        throw new Error(
          "Estratto conto già saldato: storna il saldo prima di aggiungere un acquisto di quel periodo",
        );
      if (p.fundId && persistentFundBalanceCents(state, p.fundId, "operativo") < p.amountCents)
        throw new Error("Saldo salvadanaio insufficiente");
      if (Boolean(p.recurringId) !== Boolean(p.occurrenceDate))
        throw new Error("Ricorrenza e scadenza devono essere indicate insieme");
      if (p.recurringId) {
        const rule = state.recurringRules.find((r) => r.id === p.recurringId && !r.archived);
        if (
          !rule ||
          (rule.cardId !== undefined && rule.cardId !== card.id) ||
          rule.accountId !== card.accountId ||
          rule.fundId !== p.fundId ||
          !recurringDates(
            rule.firstDate,
            p.occurrenceDate!,
            p.occurrenceDate!,
            rule.frequency,
            rule.endedOn,
          ).length
        )
          throw new Error("Scadenza ricorrente non corrispondente alla carta");
        if (
          activeMovements(state).some(
            (m) => m.recurringId === p.recurringId && m.occurrenceDate === p.occurrenceDate,
          ) ||
          state.cardPurchases.some(
            (item) =>
              !item.voidedAt &&
              item.recurringId === p.recurringId &&
              item.occurrenceDate === p.occurrenceDate,
          )
        )
          throw new Error("Scadenza già pagata");
      }
      state.cardPurchases.push({
        ...p,
        ...cycle,
        origin: "purchase",
        voidedAt: null,
        voidReason: null,
      });
      if (p.fundId)
        state.fundEntries.push({
          id: `${p.id}:fund`,
          fundId: p.fundId,
          movementId: p.id,
          date: p.date,
          amountCents: -p.amountCents,
          kind: "use",
          role: "operativo",
        });
      assertCoverage(state, today);
      break;
    }
    case "settleCreditCard": {
      const statement = creditCardStatements(state).find(
        (s) => s.cardId === op.cardId && s.dueDate === op.dueDate,
      );
      if (!statement) throw new Error("Estratto conto già saldato o non trovato");
      assertFinancialId(state, op.settlementId);
      assertPaymentDate(state, op.date, today, [statement.accountId]);
      if (
        op.date < statement.closingDate ||
        state.cardPurchases.some((p) => statement.purchaseIds.includes(p.id) && p.date > op.date)
      )
        throw new Error("Il periodo della carta non è ancora chiuso alla data del saldo");
      if (op.amountCents !== statement.amountCents)
        throw new Error("L’importo deve corrispondere al totale dell’estratto conto");
      if (
        BigInt(accountBalanceCents(state, statement.accountId)) -
          accountReservedCents(state, statement.accountId) <
        BigInt(op.amountCents)
      )
        throw new Error("Saldo del conto di addebito insufficiente");
      state.cardSettlements.push({
        id: op.settlementId,
        cardId: op.cardId,
        accountId: statement.accountId,
        date: op.date,
        dueDate: op.dueDate,
        amountCents: op.amountCents,
        purchaseIds: statement.purchaseIds,
        voidedAt: null,
        voidReason: null,
      });
      assertCoverage(state, today);
      break;
    }
    case "voidCardPurchase": {
      const p = state.cardPurchases.find((p) => p.id === op.purchaseId && !p.voidedAt);
      if (!p) throw new Error("Acquisto non trovato o già stornato");
      if (!pendingCardPurchases(state).some((item) => item.id === p.id))
        throw new Error("Acquisto già saldato: storna prima il saldo carta");
      p.voidedAt = today;
      p.voidReason = op.reason;
      if (p.fundId)
        state.fundEntries.push({
          id: `${command.id}:reversal`,
          fundId: p.fundId,
          movementId: p.id,
          date: today,
          amountCents: p.amountCents,
          role: "operativo",
          kind: "reversal",
        });
      assertCoverage(state, today);
      break;
    }
    case "voidCardSettlement": {
      const t = state.cardSettlements.find((t) => t.id === op.settlementId && !t.voidedAt);
      if (!t) throw new Error("Saldo carta non trovato o già stornato");
      assertNotReconciled(state, t.id);
      t.voidedAt = today;
      t.voidReason = op.reason;
      assertCoverage(state, today);
      break;
    }
    case "startTopUp": {
      const rule = state.topUpRules.find((r) => r.id === op.ruleId && r.active);
      if (!rule) throw new Error("Regola di reintegro non trovata o disattivata");
      operatingAccount(state, rule.accountId);
      operatingAccount(state, rule.destinationId);
      assertFinancialId(state, op.transferId);
      if (
        op.occurrenceDate < rule.firstDate ||
        op.occurrenceDate > op.date ||
        topUpDates(rule, op.occurrenceDate).latest !== op.occurrenceDate
      )
        throw new Error("Scadenza di reintegro non valida");
      if (
        state.topUpTransfers.some(
          (t) =>
            t.ruleId === rule.id && t.occurrenceDate === op.occurrenceDate && t.status !== "voided",
        )
      )
        throw new Error("Ricarica già registrata per questa scadenza");
      assertPaymentDate(
        state,
        op.date,
        today,
        op.received ? [rule.accountId, rule.destinationId] : [rule.accountId],
      );
      if (
        BigInt(accountBalanceCents(state, rule.accountId)) -
          accountReservedCents(state, rule.accountId) <
        BigInt(op.amountCents)
      )
        throw new Error("Saldo conto di origine insufficiente");
      state.topUpTransfers.push({
        id: op.transferId,
        ruleId: rule.id,
        occurrenceDate: op.occurrenceDate,
        accountId: rule.accountId,
        destinationId: rule.destinationId,
        amountCents: op.amountCents,
        sentDate: op.date,
        receivedDate: op.received ? op.date : null,
        status: op.received ? "received" : "in_transit",
        voidReason: null,
      });
      assertCoverage(state, today);
      break;
    }
    case "receiveTopUp": {
      const t = state.topUpTransfers.find(
        (t) => t.id === op.transferId && t.status === "in_transit",
      );
      if (!t) throw new Error("Ricarica non trovata o già arrivata");
      if (op.date < t.sentDate) throw new Error("L’arrivo non può precedere l’invio");
      assertPaymentDate(state, op.date, today, [t.destinationId]);
      t.status = "received";
      t.receivedDate = op.date;
      assertCoverage(state, today);
      break;
    }
    case "voidTopUp": {
      const t = state.topUpTransfers.find((t) => t.id === op.transferId && t.status !== "voided");
      if (!t) throw new Error("Ricarica non trovata o già stornata");
      assertNotReconciled(state, t.id);
      t.status = "voided";
      t.voidReason = op.reason;
      assertCoverage(state, today);
      break;
    }
    case "transferAndAllocateFund": {
      const source = checkReferences(state, op.accountId, null);
      const destination = checkReferences(state, op.destinationId, null);
      const fund = state.funds.find((f) => f.id === op.fundId && !f.archived);
      if (!fund) throw new Error("Salvadanaio non trovato");
      if (source.id === destination.id) throw new Error("Scegli due conti diversi");
      assertFinancialId(state, op.movementId);
      assertPaymentDate(state, today, today, [source.id, destination.id]);
      if (op.alreadyAllocatedCents > op.amountCents)
        throw new Error("La quota già accantonata supera il trasferimento");
      if (op.alreadyAllocatedCents > persistentFundBalanceCents(state, fund.id, source.role))
        throw new Error("Saldo già accantonato insufficiente nel gruppo di origine");
      if (
        BigInt(accountBalanceCents(state, source.id)) - accountReservedCents(state, source.id) <
        BigInt(op.amountCents)
      )
        throw new Error("Saldo conto insufficiente");
      state.movements.push({
        id: op.movementId,
        accountId: source.id,
        destinationId: destination.id,
        amountCents: op.amountCents,
        date: today,
        kind: "transfer",
        description: `Trasferisci e accantona · ${fund.name}`,
        fundId: null,
        installmentId: null,
        recurringId: null,
        occurrenceDate: null,
        fundTransfer: { fundId: fund.id, alreadyAllocatedCents: op.alreadyAllocatedCents },
      });
      if (source.role !== destination.role && op.alreadyAllocatedCents > 0)
        state.fundEntries.push({
          id: `${op.movementId}:fund:out`,
          fundId: fund.id,
          movementId: op.movementId,
          date: today,
          amountCents: -op.alreadyAllocatedCents,
          kind: "release",
          role: source.role,
        });
      const allocation =
        source.role !== destination.role
          ? op.amountCents
          : op.amountCents - op.alreadyAllocatedCents;
      if (allocation > 0)
        state.fundEntries.push({
          id: `${op.movementId}:fund:in`,
          fundId: fund.id,
          movementId: op.movementId,
          date: today,
          amountCents: allocation,
          kind: "allocation",
          role: destination.role,
        });
      assertCoverage(state, today);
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
      const allocationFund = state.funds.find((f) => f.id === op.fundId)!;
      if (allocationFund.createdDate && op.date < allocationFund.createdDate)
        throw new Error("Allocazione precedente alla creazione del salvadanaio");
      if (
        op.amountCents < 0 &&
        BigInt(persistentFundBalanceCents(state, op.fundId, op.role ?? allocationFund.role)) +
          BigInt(op.amountCents) <
          0n
      )
        throw new Error("Saldo fondo insufficiente");
      state.fundEntries.push({
        id: `${command.id}:allocation`,
        fundId: op.fundId,
        movementId: null,
        date: op.date,
        amountCents: op.amountCents,
        kind: op.amountCents > 0 ? "allocation" : "release",
        role: op.role ?? allocationFund.role,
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
          .map((m) => m.id)
          .concat(
            state.cardSettlements
              .filter((t) => t.accountId === op.accountId && !t.voidedAt)
              .map((t) => t.id),
          )
          .concat(
            state.topUpTransfers
              .filter(
                (t) =>
                  (t.accountId === op.accountId ||
                    (t.destinationId === op.accountId && t.status === "received")) &&
                  t.status !== "voided",
              )
              .map((t) => t.id),
          ),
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
      if (original.fundTransfer && op.replacement)
        throw new Error(
          "Storna il trasferimento e registrane uno nuovo da Trasferisci e accantona",
        );
      const entries = state.fundEntries.filter(
        (e) => e.movementId === original.id && e.kind !== "reversal",
      );
      for (const [index, entry] of entries.entries())
        state.fundEntries.push({
          id: `${command.id}:reversal:${index}`,
          fundId: entry.fundId,
          movementId: original.id,
          date: today,
          amountCents: -entry.amountCents,
          kind: "reversal",
          ...(entry.role ? { role: entry.role } : {}),
        });
      if (op.replacement) recordMovement(state, op.replacement, today);
      assertCoverage(state, today);
      break;
    }
  }

  const accrued = accrueFundContributions(state, today);
  if (op.type === "accrueFundContributions" && accrued === 0) return state;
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
