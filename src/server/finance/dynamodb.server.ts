import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  type PutCommandInput,
  type GetCommandInput,
  type GetCommandOutput,
  type QueryCommandInput,
  type QueryCommandOutput,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import {
  applyFinanceCommand,
  createWorkspace,
  dateSchema,
  financeCommandPayload,
  financeCommandSchema,
  idSchema,
  workspaceSchema,
  type PersistentWorkspace,
} from "../../features/finance/persistence";

// Server-only module. Never import from a component or pass credentials to the browser.
type Item = Record<string, unknown>;
export type DynamoTransport = {
  get(input: GetCommandInput): Promise<GetCommandOutput>;
  query(input: QueryCommandInput): Promise<QueryCommandOutput>;
  put(input: PutCommandInput): Promise<unknown>;
  transact(input: TransactWriteCommandInput): Promise<unknown>;
};
export class FinanceServiceError extends Error {
  constructor(
    public readonly code:
      | "UNAUTHENTICATED"
      | "NOT_FOUND"
      | "CONFLICT"
      | "INVALID_COMMAND"
      | "LIMIT_EXCEEDED"
      | "UNAVAILABLE",
    message: string,
  ) {
    super(message);
    this.name = "FinanceServiceError";
  }
}
const groups = [
  "accounts",
  "funds",
  "openingEntries",
  "liabilities",
  "recurringRules",
  "movements",
  "fundEntries",
  "corrections",
  "snapshots",
  "reserveTransfers",
  "creditCards",
  "cardPurchases",
  "cardSettlements",
  "topUpRules",
  "topUpTransfers",
  "fundContributionRules",
] as const;
const encode = (value: string) => Buffer.from(value, "utf8").toString("base64url");
const partition = (owner: string, space: string) =>
  `U#${encode(idSchema.parse(owner))}#W#${encode(idSchema.parse(space))}`;
const receiptKey = (id: string) => `R#${encode(idSchema.parse(id))}`;
const feedPrefix = (account: string) => `F#${encode(account)}#`;
const key = (pk: string, sk: string) => ({ pk, sk });
function header(state: PersistentWorkspace) {
  return {
    schemaVersion: state.schemaVersion,
    id: state.id,
    ownerId: state.ownerId,
    version: state.version,
    startDate: state.startDate,
    onboarding: state.onboarding,
  };
}
function records(state: PersistentWorkspace, pk: string): Map<string, Item> {
  const result = new Map<string, Item>();
  for (const group of groups)
    for (const entity of state[group]) {
      const sk = `D#${group}#${encode(entity.id)}`;
      result.set(sk, { pk, sk, group, payload: JSON.stringify(entity) });
    }
  const reversed = new Set(state.corrections.map((c) => c.movementId));
  for (const movement of state.movements)
    for (const account of new Set(
      [movement.accountId, movement.destinationId].filter((v): v is string => v !== null),
    )) {
      const sk = `${feedPrefix(account)}${movement.date}#${encode(movement.id)}`;
      result.set(sk, {
        pk,
        sk,
        payload: JSON.stringify({ ...movement, reversed: reversed.has(movement.id) }),
      });
    }
  for (const settlement of state.cardSettlements) {
    const sk = `${feedPrefix(settlement.accountId)}${settlement.date}#${encode(settlement.id)}`;
    result.set(sk, {
      pk,
      sk,
      payload: JSON.stringify({
        ...settlement,
        kind: "card_settlement",
        reversed: Boolean(settlement.voidedAt),
      }),
    });
  }
  for (const transfer of state.topUpTransfers) {
    for (const [accountId, date, direction] of [
      [transfer.accountId, transfer.sentDate, "out"],
      ...(transfer.receivedDate ? [[transfer.destinationId, transfer.receivedDate, "in"]] : []),
    ]) {
      const sk = `${feedPrefix(accountId!)}${date}#${encode(transfer.id)}`;
      result.set(sk, {
        pk,
        sk,
        payload: JSON.stringify({
          ...transfer,
          kind: "topup",
          date,
          direction,
          reversed: transfer.status === "voided",
        }),
      });
    }
  }
  return result;
}
function limited(items: Item[], actions: number) {
  // Conservative JSON byte bounds leave headroom below DynamoDB's hard limits.
  const sizes = items.map((item) => Buffer.byteLength(JSON.stringify(item), "utf8"));
  if (actions > 100 || sizes.some((n) => n > 350000) || sizes.reduce((a, b) => a + b, 0) > 3500000)
    throw new FinanceServiceError(
      "LIMIT_EXCEEDED",
      "Operazione troppo grande: nessun dato salvato",
    );
}
function conditionalFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "ConditionalCheckFailedException") return true;
  if (error.name !== "TransactionCanceledException") return false;
  const reasons = (error as Error & { CancellationReasons?: { Code?: string }[] })
    .CancellationReasons;
  return Boolean(reasons?.some((r) => r.Code === "ConditionalCheckFailed"));
}
function decodePayload(item: Item): unknown {
  if (typeof item["payload"] !== "string")
    throw new FinanceServiceError("UNAVAILABLE", "Dati salvati non validi");
  try {
    return JSON.parse(item["payload"]);
  } catch {
    throw new FinanceServiceError("UNAVAILABLE", "Dati salvati non validi");
  }
}
const receiptSchema = z
  .object({ id: idSchema, payload: z.string(), version: z.number().int().nonnegative() })
  .strict();
const cursorSchema = z.object({ pk: z.string(), sk: z.string(), scope: z.string() }).strict();
export class DynamoFinanceStore {
  constructor(
    private readonly io: DynamoTransport,
    private readonly tableName: string,
  ) {
    if (!tableName.trim()) throw new Error("Nome tabella richiesto");
  }
  private async item(pk: string, sk: string) {
    return (
      await this.io.get({ TableName: this.tableName, Key: key(pk, sk), ConsistentRead: true })
    ).Item;
  }
  async load(owner: string, space: string): Promise<PersistentWorkspace> {
    const pk = partition(owner, space);
    for (let attempt = 0; attempt < 3; attempt++) {
      const first = await this.item(pk, "META");
      if (!first) throw new FinanceServiceError("NOT_FOUND", "Spazio personale non trovato");
      const arrays: Record<string, unknown[]> = Object.fromEntries(groups.map((g) => [g, []]));
      let cursor: QueryCommandOutput["LastEvaluatedKey"];
      do {
        const page = await this.io.query({
          TableName: this.tableName,
          KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
          ExpressionAttributeValues: { ":pk": pk, ":prefix": "D#" },
          ConsistentRead: true,
          ...(cursor ? { ExclusiveStartKey: cursor } : {}),
        });
        for (const entity of page.Items ?? []) {
          const group = entity["group"];
          if (
            typeof group !== "string" ||
            !groups.includes(group as (typeof groups)[number]) ||
            entity["pk"] !== pk
          )
            throw new FinanceServiceError("UNAVAILABLE", "Dati salvati non validi");
          arrays[group]!.push(decodePayload(entity));
        }
        cursor = page.LastEvaluatedKey;
      } while (cursor);
      const last = await this.item(pk, "META");
      if (!last || first["version"] !== last["version"]) continue;
      const parsed = workspaceSchema.safeParse({
        ...(decodePayload(first) as object),
        ...arrays,
        receipts: [],
      });
      if (!parsed.success) throw new FinanceServiceError("UNAVAILABLE", "Dati salvati non validi");
      const state = parsed.data;
      if (state.ownerId !== owner || state.id !== space || state.version !== first["version"])
        throw new FinanceServiceError("UNAVAILABLE", "Dati salvati non validi");
      return state;
    }
    throw new FinanceServiceError("CONFLICT", "Lo spazio sta cambiando: riprova il caricamento");
  }
  async create(owner: string, space: string, startDate: string): Promise<PersistentWorkspace> {
    const state = createWorkspace({ id: space, ownerId: owner, startDate });
    const pk = partition(owner, space);
    const item = { pk, sk: "META", version: 0, payload: JSON.stringify(header(state)) };
    limited([item], 1);
    try {
      await this.io.put({
        TableName: this.tableName,
        Item: item,
        ConditionExpression: "attribute_not_exists(pk)",
      });
      return state;
    } catch (error) {
      if (!conditionalFailure(error)) throw error;
      const current = await this.load(owner, space);
      if (current.startDate !== startDate)
        throw new FinanceServiceError(
          "CONFLICT",
          "Spazio già creato con un’altra data di partenza",
        );
      return current;
    }
  }
  private async receipt(pk: string, id: string) {
    const item = await this.item(pk, receiptKey(id));
    if (!item) return null;
    const parsed = receiptSchema.safeParse(decodePayload(item));
    if (!parsed.success)
      throw new FinanceServiceError("UNAVAILABLE", "Ricevuta salvata non valida");
    return parsed.data;
  }
  async execute(owner: string, input: unknown, today: string): Promise<PersistentWorkspace> {
    const command = financeCommandSchema.parse(input);
    dateSchema.parse(today);
    const pk = partition(owner, command.workspaceId);
    const fingerprint = financeCommandPayload(command);
    const existing = await this.receipt(pk, command.id);
    if (existing) {
      if (existing.payload !== fingerprint)
        throw new FinanceServiceError(
          "CONFLICT",
          "Identificativo già usato per un’altra operazione",
        );
      return this.load(owner, command.workspaceId);
    }
    const before = await this.load(owner, command.workspaceId);
    if (before.version !== command.expectedVersion) {
      const raced = await this.receipt(pk, command.id);
      if (raced?.payload === fingerprint) return before;
      throw new FinanceServiceError("CONFLICT", "Dati modificati: ricarica prima di riprovare");
    }
    let after: PersistentWorkspace;
    try {
      after = applyFinanceCommand(before, command, owner, today);
    } catch (error) {
      throw new FinanceServiceError(
        command.expectedVersion !== before.version ? "CONFLICT" : "INVALID_COMMAND",
        error instanceof Error ? error.message : "Comando non valido",
      );
    }
    if (after.version === before.version) return before;
    const previous = records(before, pk),
      next = records(after, pk);
    const meta = { pk, sk: "META", version: after.version, payload: JSON.stringify(header(after)) };
    const receipt = {
      pk,
      sk: receiptKey(command.id),
      payload: JSON.stringify(after.receipts.at(-1)),
    };
    const writes: NonNullable<TransactWriteCommandInput["TransactItems"]> = [
      {
        Put: {
          TableName: this.tableName,
          Item: meta,
          ConditionExpression: "#version = :expected",
          ExpressionAttributeNames: { "#version": "version" },
          ExpressionAttributeValues: { ":expected": before.version },
        },
      },
      {
        Put: {
          TableName: this.tableName,
          Item: receipt,
          ConditionExpression: "attribute_not_exists(pk)",
        },
      },
    ];
    const items: Item[] = [meta, receipt];
    for (const [sk, item] of next)
      if (JSON.stringify(item) !== JSON.stringify(previous.get(sk))) {
        writes.push({ Put: { TableName: this.tableName, Item: item } });
        items.push(item);
      }
    // Domain commands are append-only except for versioned entity/projection updates.
    for (const sk of previous.keys())
      if (!next.has(sk))
        throw new FinanceServiceError("INVALID_COMMAND", "Rimozione di storico non consentita");
    limited(items, writes.length);
    try {
      await this.io.transact({ TransactItems: writes });
      return { ...after, receipts: [] };
    } catch (error) {
      if (!conditionalFailure(error)) throw error;
      const receipt = await this.receipt(pk, command.id);
      if (receipt?.payload === fingerprint) return this.load(owner, command.workspaceId);
      throw new FinanceServiceError("CONFLICT", "Dati modificati: ricarica prima di riprovare");
    }
  }
  async movements(owner: string, input: unknown) {
    const q = z
      .object({
        workspaceId: idSchema,
        accountId: idSchema,
        limit: z.number().int().min(1).max(100).default(25),
        from: dateSchema.optional(),
        to: dateSchema.optional(),
        cursor: z.string().max(8000).optional(),
      })
      .strict()
      .parse(input);
    if (q.from && q.to && q.from > q.to)
      throw new FinanceServiceError("INVALID_COMMAND", "Periodo non valido");
    const pk = partition(owner, q.workspaceId),
      prefix = feedPrefix(q.accountId);
    const scope = createHash("sha256")
      .update(JSON.stringify([pk, q.accountId, q.from ?? null, q.to ?? null]))
      .digest("hex");
    let cursor: Item | undefined;
    if (q.cursor) {
      try {
        const parsed = cursorSchema.parse(
          JSON.parse(Buffer.from(q.cursor, "base64url").toString("utf8")),
        );
        if (parsed.pk !== pk || !parsed.sk.startsWith(prefix) || parsed.scope !== scope)
          throw new Error();
        cursor = key(parsed.pk, parsed.sk);
      } catch {
        throw new FinanceServiceError(
          "INVALID_COMMAND",
          "Cursore non valido per questo conto o periodo",
        );
      }
    }
    // Validate account membership without loading the complete financial history.
    const account = await this.item(pk, `D#accounts#${encode(q.accountId)}`);
    if (!account) throw new FinanceServiceError("NOT_FOUND", "Conto non trovato");
    const result = await this.io.query({
      TableName: this.tableName,
      KeyConditionExpression: "pk = :pk AND sk BETWEEN :from AND :to",
      ExpressionAttributeValues: {
        ":pk": pk,
        ":from": `${prefix}${q.from ?? "0000-01-01"}`,
        ":to": `${prefix}${q.to ?? "9999-12-31"}#~`,
      },
      ConsistentRead: true,
      ScanIndexForward: false,
      Limit: q.limit,
      ...(cursor ? { ExclusiveStartKey: cursor } : {}),
    });
    return {
      items: (result.Items ?? []).map(decodePayload),
      cursor: result.LastEvaluatedKey
        ? Buffer.from(JSON.stringify({ ...result.LastEvaluatedKey, scope }), "utf8").toString(
            "base64url",
          )
        : null,
    };
  }
}
export function createDynamoFinanceStore(config: { region: string; tableName: string }) {
  if (!config.region.trim()) throw new Error("Regione AWS richiesta");
  const raw = new DynamoDBClient({ region: config.region });
  const client = DynamoDBDocumentClient.from(raw, {
    marshallOptions: { removeUndefinedValues: false, allowImpreciseNumbers: false },
  });
  return new DynamoFinanceStore(
    {
      get: (input) => client.send(new GetCommand(input)),
      query: (input) => client.send(new QueryCommand(input)),
      put: (input) => client.send(new PutCommand(input)),
      transact: (input) => client.send(new TransactWriteCommand(input)),
    },
    config.tableName,
  );
}
