// @vitest-environment node
import { describe, expect, it } from "vitest";
import type {
  GetCommandInput,
  QueryCommandInput,
  PutCommandInput,
  TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import {
  accountBalanceCents,
  monthlyInstallmentDates,
  persistentFundBalanceCents,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../../features/finance/persistence";
import { DynamoFinanceStore, type DynamoTransport } from "./dynamodb.server";
import { createFinanceResolver } from "./resolver.server";
type Item = Record<string, unknown>;
const id = (item: Item) => JSON.stringify([item["pk"], item["sk"]]);
class FakeDynamo implements DynamoTransport {
  rows = new Map<string, Item>();
  writes: TransactWriteCommandInput[] = [];
  reads: GetCommandInput[] = [];
  queries: QueryCommandInput[] = [];
  pageSize = 2;
  failNext = false;
  loseReply = false;
  onQuery: (() => void) | undefined;
  async get(input: GetCommandInput) {
    this.reads.push(input);
    const row = this.rows.get(id(input.Key!));
    return { $metadata: {}, ...(row ? { Item: structuredClone(row) } : {}) };
  }
  async put(input: PutCommandInput) {
    if (this.rows.has(id(input.Item!)))
      throw Object.assign(new Error("conditional"), { name: "ConditionalCheckFailedException" });
    this.rows.set(id(input.Item!), structuredClone(input.Item!));
    return { $metadata: {} };
  }
  async query(input: QueryCommandInput) {
    this.queries.push(input);
    this.onQuery?.();
    const values = input.ExpressionAttributeValues!;
    let rows = [...this.rows.values()].filter((r) => r["pk"] === values[":pk"]);
    rows = rows.filter((r) =>
      values[":prefix"]
        ? String(r["sk"]).startsWith(values[":prefix"])
        : String(r["sk"]) >= values[":from"] && String(r["sk"]) <= values[":to"],
    );
    rows.sort((a, b) => (a["sk"] === b["sk"] ? 0 : String(a["sk"]) < String(b["sk"]) ? -1 : 1));
    if (input.ScanIndexForward === false) rows.reverse();
    if (input.ExclusiveStartKey) {
      const at = rows.findIndex((r) => id(r) === id(input.ExclusiveStartKey!));
      rows = rows.slice(at + 1);
    }
    const count = Math.min(input.Limit ?? this.pageSize, this.pageSize),
      page = rows.slice(0, count);
    const last = rows.length > count ? page.at(-1) : undefined;
    return {
      $metadata: {},
      Items: structuredClone(page),
      ...(last ? { LastEvaluatedKey: { pk: last["pk"], sk: last["sk"] } } : {}),
    };
  }
  async transact(input: TransactWriteCommandInput) {
    await Promise.resolve();
    this.writes.push(input);
    if (this.failNext) {
      this.failNext = false;
      throw new Error("transport failure");
    }
    for (const action of input.TransactItems ?? []) {
      const put = action.Put!;
      const previous = this.rows.get(id(put.Item!));
      const failed =
        put.ConditionExpression === "attribute_not_exists(pk)"
          ? Boolean(previous)
          : put.ConditionExpression === "#version = :expected"
            ? previous?.["version"] !== put.ExpressionAttributeValues?.[":expected"]
            : false;
      if (failed)
        throw Object.assign(new Error("conflict"), {
          name: "TransactionCanceledException",
          CancellationReasons: [{ Code: "ConditionalCheckFailed" }],
        });
    }
    for (const action of input.TransactItems ?? [])
      this.rows.set(id(action.Put!.Item!), structuredClone(action.Put!.Item!));
    if (this.loseReply) {
      this.loseReply = false;
      throw new Error("reply lost");
    }
    return { $metadata: {} };
  }
}
const today = "2026-12-02";
const command = (
  s: PersistentWorkspace,
  operation: FinanceCommand["operation"],
  name = `command-${s.version}`,
): FinanceCommand => ({ id: name, workspaceId: s.id, expectedVersion: s.version, operation });
const account = {
  id: "mps",
  name: "MPS",
  short: "M",
  color: "mps" as const,
  currency: "EUR" as const,
  role: "operativo" as const,
  access: "immediata" as const,
  openingDate: today,
  openingBalanceCents: 10000,
};
async function setup() {
  const io = new FakeDynamo(),
    store = new DynamoFinanceStore(io, "test");
  let s = await store.create("owner", "space", today);
  s = await store.execute("owner", command(s, { type: "createAccount", account }), today);
  return { io, store, s };
}
const expense = {
  id: "expense",
  accountId: "mps",
  destinationId: null,
  kind: "expense" as const,
  amountCents: 1000,
  date: today,
  description: "Spesa",
  fundId: "gas",
  installmentId: null,
  recurringId: null,
  occurrenceDate: null,
};
it("salva atomicamente la nuova data con saldi e accantonamenti e supporta il reinvio", async () => {
  const { store, s } = await setup();
  const fund = await store.execute(
    "owner",
    command(s, {
      type: "createFund",
      fund: { id: "f", name: "Test", role: "operativo", targetCents: 1000, targetDate: null },
    }),
    today,
  );
  const funded = await store.execute(
    "owner",
    command(fund, {
      type: "allocateOpening",
      entry: { id: "e", fundId: "f", date: today, kind: "opening", amountCents: 1000 },
    }),
    today,
  );
  const input = command(funded, { type: "updateSetupStartDate", startDate: "2026-12-01" });
  await store.execute("owner", input, today);
  const loaded = await store.load("owner", s.id);
  expect(loaded?.startDate).toBe("2026-12-01");
  expect(loaded?.accounts[0]?.openingDate).toBe("2026-12-01");
  expect(loaded?.openingEntries[0]?.date).toBe("2026-12-01");
  const replay = await store.execute("owner", input, today);
  expect(replay.version).toBe(loaded?.version);
});
it("conserva modifica e archiviazione del salvadanaio e delle sue voci dopo ricaricamento", async () => {
  const { store, s, io } = await setup();
  const fund = {
    id: "f",
    name: "Test",
    role: "operativo" as const,
    targetCents: 0,
    targetDate: null,
  };
  let next = await store.execute(
    "owner",
    command(s, {
      type: "createFund",
      fund,
      openingEntry: { id: "e", fundId: "f", date: today, kind: "opening", amountCents: 2000 },
    }),
    today,
  );
  next = await store.execute(
    "owner",
    command(next, {
      type: "updateSetupFund",
      fund: { ...fund, name: "Edited" },
      openingAmountCents: 0,
      openingEntryId: "unused",
    }),
    today,
  );
  let loaded = await store.load("owner", s.id);
  expect(loaded.funds[0]?.name).toBe("Edited");
  expect(persistentFundBalanceCents(loaded, "f")).toBe(0);
  const remove = command(next, { type: "removeSetupFund", fundId: "f" });
  await store.execute("owner", remove, today);
  const count = io.writes.length;
  await store.execute("owner", remove, today);
  expect(io.writes.length).toBe(count);
  loaded = await store.load("owner", s.id);
  expect(loaded.funds[0]?.archived).toBe(true);
  expect(loaded.openingEntries[0]?.id).toBe("e");
  expect(io.writes.every((w) => w.TransactItems?.every((item) => !item.Delete))).toBe(true);
});
it("salva cento rate in un unico finanziamento senza cento scritture transazionali", async () => {
  const { store, s, io } = await setup();
  const installments = monthlyInstallmentDates(today, 100).map((dueDate, i) => ({
    id: `i-${i}`,
    dueDate,
    amountCents: 100,
    accountId: "mps",
    fundId: null,
  }));
  const input = command(s, {
    type: "createLiability",
    liability: { id: "hundred", provider: "Test", description: "Cento rate", installments },
  });
  await store.execute("owner", input, today);
  expect(io.writes.at(-1)?.TransactItems).toHaveLength(3);
  expect((await store.load("owner", s.id)).liabilities[0]?.installments).toEqual(installments);
  const count = io.writes.length;
  await store.execute("owner", input, today);
  expect(io.writes.length).toBe(count);
});
describe("Adattatore DynamoDB", () => {
  it("crea uno spazio una volta e isola le letture sul proprietario", async () => {
    const { io, store, s } = await setup();
    expect((await store.create("owner", "space", today)).version).toBe(s.version);
    await expect(store.load("other", "space")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(store.create("owner", "space", "2026-12-01")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(io.reads.every((r) => r.ConsistentRead === true)).toBe(true);
  });
  it("salva movimento e ledger nella stessa transazione e li ricarica da più pagine", async () => {
    const { io, store, s: initial } = await setup();
    let s = initial;
    s = await store.execute(
      "owner",
      command(s, {
        type: "createFund",
        fund: { id: "gas", name: "Gas", role: "operativo", targetCents: 10000, targetDate: null },
      }),
      today,
    );
    s = await store.execute(
      "owner",
      command(s, {
        type: "allocateOpening",
        entry: { id: "opening", fundId: "gas", date: today, amountCents: 3000, kind: "opening" },
      }),
      today,
    );
    s = await store.execute("owner", command(s, { type: "completeSetup" }), today);
    const c = command(s, { type: "recordMovement", movement: expense });
    s = await store.execute("owner", c, today);
    const writes = io.writes.at(-1)!.TransactItems!;
    expect(writes.some((w) => String(w.Put?.Item?.["sk"]).startsWith("D#movements#"))).toBe(true);
    expect(writes.some((w) => String(w.Put?.Item?.["sk"]).startsWith("D#fundEntries#"))).toBe(true);
    expect(writes.some((w) => String(w.Put?.Item?.["sk"]).startsWith("R#"))).toBe(true);
    const loaded = await store.load("owner", "space");
    expect(accountBalanceCents(loaded, "mps")).toBe(9000);
    expect(persistentFundBalanceCents(loaded, "gas")).toBe(2000);
    expect(loaded.receipts).toEqual([]);
    const count = io.writes.length;
    await store.execute("owner", c, today);
    expect(io.writes).toHaveLength(count);
    expect(io.queries.some((q) => Boolean(q.ExclusiveStartKey))).toBe(true);
  });
  it("salva modifiche e archiviazioni senza cancellazioni fisiche e le ricarica", async () => {
    const { store, io, s } = await setup();
    const updated = await store.execute(
      "owner",
      command(s, {
        type: "updateSetupAccount",
        account: { ...account, name: "Corretto", openingBalanceCents: 12000 },
      }),
      today,
    );
    const removal = command(updated, { type: "removeSetupAccount", accountId: "mps" });
    const archived = await store.execute("owner", removal, today);
    const loaded = await store.load("owner", "space");
    expect(loaded.accounts[0]).toMatchObject({
      name: "Corretto",
      archived: true,
      openingBalanceCents: 12000,
    });
    expect(io.writes.at(-1)?.TransactItems?.every((item) => Boolean(item.Put))).toBe(true);
    expect(await store.execute("owner", removal, today)).toEqual(archived);
  });
  it("impedisce aggiornamenti parziali e recupera un invio la cui risposta è andata persa", async () => {
    const { io, store, s } = await setup();
    const c = command(s, {
      type: "createFund",
      fund: { id: "gas", name: "Gas", role: "operativo", targetCents: 1000, targetDate: null },
    });
    io.failNext = true;
    await expect(store.execute("owner", c, today)).rejects.toThrow("transport");
    expect((await store.load("owner", "space")).funds).toEqual([]);
    io.loseReply = true;
    await expect(store.execute("owner", c, today)).rejects.toThrow("lost");
    const saved = await store.execute("owner", c, today);
    expect(saved.funds).toHaveLength(1);
    expect(saved.version).toBe(s.version + 1);
    await expect(
      store.execute("owner", { ...c, operation: { type: "completeSetup" } }, today),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("consente una sola scrittura concorrente sulla stessa versione", async () => {
    const { store, s } = await setup();
    const a = command(
      s,
      {
        type: "createFund",
        fund: { id: "a", name: "A", role: "operativo", targetCents: 100, targetDate: null },
      },
      "a",
    );
    const b = command(
      s,
      {
        type: "createFund",
        fund: { id: "b", name: "B", role: "operativo", targetCents: 100, targetDate: null },
      },
      "b",
    );
    const result = await Promise.allSettled([
      store.execute("owner", a, today),
      store.execute("owner", b, today),
    ]);
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await store.load("owner", "space")).funds).toHaveLength(1);
  });
  it("riconosce due invii concorrenti dello stesso comando senza duplicare", async () => {
    const { store, s } = await setup();
    const c = command(s, {
      type: "createFund",
      fund: { id: "gas", name: "Gas", role: "operativo", targetCents: 100, targetDate: null },
    });
    const [a, b] = await Promise.all([
      store.execute("owner", c, today),
      store.execute("owner", c, today),
    ]);
    expect(a.version).toBe(b.version);
    expect((await store.load("owner", "space")).funds).toHaveLength(1);
  });
  it("ricomincia una lettura se la versione cambia durante la paginazione", async () => {
    const { io, store } = await setup();
    io.queries = [];
    let changed = false;
    io.onQuery = () => {
      if (changed) return;
      changed = true;
      const entry = [...io.rows.entries()].find(([, v]) => v["sk"] === "META")!;
      const old = JSON.parse(String(entry[1]["payload"]));
      io.rows.set(entry[0], {
        ...entry[1],
        version: old.version + 1,
        payload: JSON.stringify({ ...old, version: old.version + 1 }),
      });
    };
    const loaded = await store.load("owner", "space");
    expect(loaded.version).toBe(2);
    expect(io.queries).toHaveLength(2);
  });
  it("pagina i movimenti per conto e rifiuta cursori di altri proprietari o filtri", async () => {
    const { io, store, s } = await setup();
    let state = await store.execute("owner", command(s, { type: "completeSetup" }), today);
    for (let i = 0; i < 5; i++)
      state = await store.execute(
        "owner",
        command(state, {
          type: "recordMovement",
          movement: { ...expense, fundId: null, id: `expense-${i}`, amountCents: 10 },
        }),
        today,
      );
    const first = await store.movements("owner", {
      workspaceId: "space",
      accountId: "mps",
      limit: 2,
    });
    expect(first.items).toHaveLength(2);
    expect(first.cursor).not.toBeNull();
    const second = await store.movements("owner", {
      workspaceId: "space",
      accountId: "mps",
      limit: 2,
      cursor: first.cursor,
    });
    expect(second.items).toHaveLength(2);
    expect(first.items).not.toEqual(second.items);
    await expect(
      store.movements("other", { workspaceId: "space", accountId: "mps", cursor: first.cursor }),
    ).rejects.toMatchObject({ code: "INVALID_COMMAND" });
    await expect(
      store.movements("owner", {
        workspaceId: "space",
        accountId: "mps",
        from: today,
        cursor: first.cursor,
      }),
    ).rejects.toMatchObject({ code: "INVALID_COMMAND" });
    expect(io.queries.at(-1)?.ScanIndexForward).toBe(false);
  });
  it("rifiuta un’operazione troppo grande prima di scrivere", async () => {
    const { io, store, s } = await setup();
    const count = io.writes.length;
    const installments = Array.from({ length: 4000 }, (_, i) => ({
      id: `rate-${i}`,
      accountId: "mps",
      fundId: null,
      amountCents: 1,
      dueDate: today,
    }));
    await expect(
      store.execute(
        "owner",
        command(s, {
          type: "createLiability",
          liability: { id: "big", provider: "P", description: "D", installments },
        }),
        today,
      ),
    ).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" });
    expect(io.writes).toHaveLength(count);
    expect((await store.load("owner", "space")).liabilities).toEqual([]);
  });
});
describe("Ingresso AppSync", () => {
  it("deriva il proprietario dall’identità verificata e rifiuta identità o campi client arbitrari", async () => {
    const io = new FakeDynamo(),
      store = new DynamoFinanceStore(io, "test");
    const resolver = createFinanceResolver(store, {
      cognitoIssuer: "https://issuer.example",
      now: () => new Date("2026-12-02T12:00:00Z"),
    });
    const event = {
      fieldName: "createFinanceWorkspace",
      arguments: { workspaceId: "space", startDate: today },
    };
    await expect(resolver(event)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(
      resolver({ ...event, identity: { sub: "owner", issuer: "https://other.example" } }),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    const identity = { sub: "owner", issuer: "https://issuer.example" };
    await expect(
      resolver({ ...event, identity, arguments: { ...event.arguments, ownerId: "forged" } }),
    ).rejects.toMatchObject({ code: "INVALID_COMMAND" });
    expect(((await resolver({ ...event, identity })) as PersistentWorkspace).ownerId).toBe("owner");
  });
  it("usa il giorno italiano e non restituisce errori grezzi dello storage", async () => {
    const io = new FakeDynamo(),
      store = new DynamoFinanceStore(io, "test");
    const resolver = createFinanceResolver(store, {
      cognitoIssuer: "https://issuer.example",
      now: () => new Date("2026-12-01T23:30:00Z"),
    });
    const identity = { sub: "owner", issuer: "https://issuer.example" };
    const s = (await resolver({
      identity,
      fieldName: "createFinanceWorkspace",
      arguments: { workspaceId: "space", startDate: today },
    })) as PersistentWorkspace;
    io.failNext = true;
    await expect(
      resolver({
        identity,
        fieldName: "executeFinanceCommand",
        arguments: command(s, { type: "createAccount", account }),
      }),
    ).rejects.toMatchObject({ code: "UNAVAILABLE" });
  });
});

it("persiste carte, debiti e reintegri con ricevute e letture coerenti", async () => {
  const { io, store, s: initial } = await setup();
  let s = initial;
  s = await store.execute(
    "owner",
    command(s, {
      type: "createAccount",
      account: { ...account, id: "sat", name: "Satispay", openingBalanceCents: 0 },
    }),
    today,
  );
  s = await store.execute(
    "owner",
    command(s, {
      type: "saveCreditCard",
      card: {
        id: "card",
        name: "Visa",
        accountId: "mps",
        closingDay: 31,
        paymentDay: 15,
        active: true,
      },
      openingDebt: { id: "opening-debt", amountCents: 1000, dueDate: "2026-12-15" },
    }),
    today,
  );
  s = await store.execute(
    "owner",
    command(s, {
      type: "saveTopUpRule",
      rule: {
        id: "rule",
        name: "Satispay",
        accountId: "mps",
        destinationId: "sat",
        targetCents: 2000,
        minimumCents: 500,
        firstDate: today,
        frequency: "weekly",
        active: true,
      },
    }),
    today,
  );
  s = await store.execute("owner", command(s, { type: "completeSetup" }), today);
  const purchase = command(s, {
    type: "recordCardPurchase",
    purchase: {
      id: "purchase",
      cardId: "card",
      date: today,
      amountCents: 500,
      description: "Acquisto",
      fundId: null,
      recurringId: null,
      occurrenceDate: null,
    },
  });
  s = await store.execute("owner", purchase, today);
  const count = io.writes.length;
  await store.execute("owner", purchase, today);
  expect(io.writes.length).toBe(count);
  s = await store.execute(
    "owner",
    command(s, {
      type: "startTopUp",
      transferId: "topup",
      ruleId: "rule",
      occurrenceDate: today,
      date: today,
      amountCents: 2000,
      received: false,
    }),
    today,
  );
  s = await store.execute(
    "owner",
    command(s, { type: "receiveTopUp", transferId: "topup", date: today }),
    today,
  );
  s = await store.execute(
    "owner",
    command(s, {
      type: "settleCreditCard",
      settlementId: "settlement",
      cardId: "card",
      dueDate: "2026-12-15",
      date: "2026-12-15",
      amountCents: 1000,
    }),
    "2026-12-15",
  );
  const loaded = await store.load("owner", "space");
  expect(loaded.creditCards).toHaveLength(1);
  expect(loaded.cardPurchases).toHaveLength(2);
  expect(loaded.cardSettlements).toHaveLength(1);
  expect(loaded.topUpRules).toHaveLength(1);
  expect(loaded.topUpTransfers[0]?.status).toBe("received");
  expect(accountBalanceCents(loaded, "mps")).toBe(7000);
  expect(accountBalanceCents(loaded, "sat")).toBe(2000);
  const feed = await store.movements("owner", { workspaceId: "space", accountId: "sat" });
  expect(feed.items).toHaveLength(1);
});

it("ricarica separatamente i due periodi iniziali della carta", async () => {
  const { store, s: initial } = await setup();
  const op = command(initial, {
    type: "saveCreditCard",
    card: {
      id: "two-periods",
      name: "Carta",
      accountId: "mps",
      closingDay: 31,
      paymentDay: 15,
      active: true,
    },
    openingDebt: null,
    openingDebts: [
      { id: "closed", period: "closed", amountCents: 2000, dueDate: "2026-12-15" },
      { id: "current", period: "current", amountCents: 1000, dueDate: "2027-01-15" },
    ],
  });
  await store.execute("owner", op, today);
  await store.execute("owner", op, today);
  const loaded = await store.load("owner", "space");
  expect(loaded.cardPurchases.map((p) => [p.openingPeriod, p.amountCents, p.dueDate])).toEqual([
    ["closed", 2000, "2026-12-15"],
    ["current", 1000, "2027-01-15"],
  ]);
});

it("salva quote automatiche e avanzamento insieme, senza scritture per aggiornamenti vuoti", async () => {
  const { store, io, s: initial } = await setup();
  let s = await store.execute(
    "owner",
    command(initial, {
      type: "createFund",
      fund: {
        id: "scheduled-fund",
        name: "Gas",
        role: "operativo",
        targetCents: 0,
        targetDate: null,
      },
      contributionPlan: {
        id: "scheduled-rule",
        amountCents: 3500,
        frequency: "monthly",
        firstDate: "2026-12-05",
      },
    }),
    today,
  );
  s = await store.execute("owner", command(s, { type: "completeSetup" }), today);
  const input = command(s, { type: "accrueFundContributions" });
  const writes = io.writes.length;
  const beforeDue = await store.execute("owner", input, "2026-12-04");
  expect(beforeDue.version).toBe(s.version);
  expect(io.writes.length).toBe(writes);
  s = await store.execute("owner", input, "2026-12-09");
  const loaded = await store.load("owner", "space");
  expect(loaded.fundContributionRules[0]?.throughDate).toBe("2026-12-05");
  expect(loaded.fundEntries[0]).toMatchObject({
    amountCents: 3500,
    date: "2026-12-09",
    scheduledDate: "2026-12-05",
  });
  expect(accountBalanceCents(loaded, "mps")).toBe(10000);
  expect(persistentFundBalanceCents(loaded, "scheduled-fund")).toBe(3500);
  const transaction = io.writes.at(-1)?.TransactItems ?? [];
  expect(
    transaction.some((w) => String(w.Put?.Item?.["sk"]).startsWith("D#fundContributionRules#")),
  ).toBe(true);
  expect(transaction.some((w) => String(w.Put?.Item?.["sk"]).startsWith("D#fundEntries#"))).toBe(
    true,
  );
  const count = io.writes.length;
  await store.execute("owner", input, "2026-12-09");
  await store.execute("owner", command(s, { type: "accrueFundContributions" }), "2026-12-09");
  expect(io.writes.length).toBe(count);
});
it("un solo dispositivo accantona la quota sulla stessa versione", async () => {
  const { store, s: initial } = await setup();
  let s = await store.execute(
    "owner",
    command(initial, {
      type: "createFund",
      fund: { id: "race-fund", name: "Gas", role: "operativo", targetCents: 0, targetDate: null },
      contributionPlan: {
        id: "race-rule",
        amountCents: 3500,
        frequency: "weekly",
        firstDate: "2026-12-05",
      },
    }),
    today,
  );
  s = await store.execute("owner", command(s, { type: "completeSetup" }), today);
  const result = await Promise.allSettled([
    store.execute(
      "owner",
      command(s, { type: "accrueFundContributions" }, "device-a"),
      "2026-12-09",
    ),
    store.execute(
      "owner",
      command(s, { type: "accrueFundContributions" }, "device-b"),
      "2026-12-09",
    ),
  ]);
  expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const loaded = await store.load("owner", "space");
  expect(loaded.fundEntries).toHaveLength(1);
  expect(persistentFundBalanceCents(loaded, "race-fund")).toBe(3500);
});

it("ricarica la frequenza annuale e non duplica la regola al reinvio", async () => {
  const { store, s } = await setup();
  const input = command(s, {
    type: "createRecurring",
    rule: {
      id: "annual",
      description: "Abbonamento annuale",
      amountCents: 9900,
      accountId: "mps",
      fundId: null,
      firstDate: "2027-01-15",
      frequency: "yearly",
    },
  });
  await store.execute("owner", input, today);
  await store.execute("owner", input, today);
  const loaded = await store.load("owner", "space");
  expect(loaded.recurringRules).toHaveLength(1);
  expect(loaded.recurringRules[0]).toMatchObject({
    frequency: "yearly",
    amountCents: 9900,
    firstDate: "2027-01-15",
  });
});

it("salva modifica ed eliminazione del finanziamento con reinvii idempotenti", async () => {
  const { store, io, s: initial } = await setup();
  const loan = {
    id: "loan-edit",
    provider: "Klarna",
    description: "Prima",
    installments: [
      { id: "edit-i", amountCents: 1000, dueDate: "2026-12-15", accountId: "mps", fundId: null },
    ],
  };
  let s = await store.execute(
    "owner",
    command(initial, { type: "createLiability", liability: loan }),
    today,
  );
  const edit = command(s, {
    type: "updateSetupLiability",
    liability: {
      ...loan,
      description: "Corretta",
      installments: [{ ...loan.installments[0]!, amountCents: 2000 }],
    },
  });
  s = await store.execute("owner", edit, today);
  const writes = io.writes.length;
  await store.execute("owner", edit, today);
  expect(io.writes.length).toBe(writes);
  let loaded = await store.load("owner", "space");
  expect(loaded.liabilities[0]).toMatchObject({
    description: "Corretta",
    installments: [{ id: "edit-i", amountCents: 2000 }],
  });
  const remove = command(s, { type: "removeSetupLiability", liabilityId: loan.id });
  await store.execute("owner", remove, today);
  const afterRemove = io.writes.length;
  await store.execute("owner", remove, today);
  expect(io.writes.length).toBe(afterRemove);
  loaded = await store.load("owner", "space");
  expect(loaded.liabilities[0]?.archived).toBe(true);
  expect(accountBalanceCents(loaded, "mps")).toBe(10000);
});

it("salva modifica ed eliminazione delle ricorrenze senza duplicare i reinvii", async () => {
  const { store, io, s: initial } = await setup();
  const rule = {
    id: "recurring-edit",
    description: "Abbonamento",
    amountCents: 1500,
    accountId: "mps",
    fundId: null,
    firstDate: "2026-12-10",
    frequency: "monthly" as const,
  };
  let s = await store.execute("owner", command(initial, { type: "createRecurring", rule }), today);
  const edit = command(s, {
    type: "updateSetupRecurring",
    rule: { ...rule, frequency: "yearly", amountCents: 9000 },
  });
  s = await store.execute("owner", edit, today);
  const writes = io.writes.length;
  await store.execute("owner", edit, today);
  expect(io.writes.length).toBe(writes);
  const edited = await store.load("owner", "space");
  expect(edited.recurringRules[0]).toMatchObject({ frequency: "yearly", amountCents: 9000 });
  const remove = command(s, { type: "removeSetupRecurring", recurringId: rule.id });
  await store.execute("owner", remove, today);
  const afterRemove = io.writes.length;
  await store.execute("owner", remove, today);
  expect(io.writes.length).toBe(afterRemove);
  const loaded = await store.load("owner", "space");
  expect(loaded.recurringRules[0]?.archived).toBe(true);
  expect(accountBalanceCents(loaded, "mps")).toBe(10000);
});

it("conserva il metodo carta della ricorrenza al ricaricamento e al reinvio", async () => {
  const { store, s: initial } = await setup();
  const s = await store.execute(
    "owner",
    command(initial, {
      type: "saveCreditCard",
      card: {
        id: "visa",
        name: "Visa",
        accountId: "mps",
        active: true,
        closingDay: 31,
        paymentDay: 15,
      },
      openingDebt: null,
    }),
    today,
  );
  const input = command(s, {
    type: "createRecurring",
    rule: {
      id: "card-rule",
      description: "Netflix",
      accountId: "mps",
      cardId: "visa",
      fundId: null,
      firstDate: "2026-12-10",
      frequency: "monthly",
      amountCents: 1500,
    },
  });
  await store.execute("owner", input, today);
  await store.execute("owner", input, today);
  const loaded = await store.load("owner", "space");
  expect(loaded.recurringRules).toHaveLength(1);
  expect(loaded.recurringRules[0]?.cardId).toBe("visa");
});

it("salva le versioni delle ricorrenze dopo la configurazione senza perdere lo storico", async () => {
  const { store, io, s: initial } = await setup();
  const rule = {
    id: "live-rule",
    description: "Abbonamento",
    amountCents: 1500,
    accountId: "mps",
    fundId: null,
    firstDate: "2026-12-10",
    frequency: "monthly" as const,
  };
  let s = await store.execute("owner", command(initial, { type: "createRecurring", rule }), today);
  s = await store.execute("owner", command(s, { type: "completeSetup" }), today);
  const input = command(s, {
    type: "reviseRecurring",
    previousId: rule.id,
    rule: { ...rule, id: "revised-rule", amountCents: 2000, firstDate: "2026-12-15" },
  });
  io.failNext = true;
  await expect(store.execute("owner", input, today)).rejects.toThrow();
  let loaded = await store.load("owner", "space");
  expect(loaded.recurringRules).toHaveLength(1);
  expect(loaded.recurringRules[0]?.endedOn).toBeUndefined();
  await store.execute("owner", input, today);
  const writes = io.writes.length;
  await store.execute("owner", input, today);
  expect(io.writes.length).toBe(writes);
  loaded = await store.load("owner", "space");
  expect(loaded.recurringRules[0]).toMatchObject({ id: "live-rule", endedOn: today });
  expect(loaded.recurringRules[1]).toMatchObject({
    id: "revised-rule",
    replacesId: "live-rule",
    amountCents: 2000,
  });
  expect(accountBalanceCents(loaded, "mps")).toBe(10000);
});

it("salva trasferimento e copertura insieme, proietta entrambi i conti e non duplica un reinvio", async () => {
  const { io, store, s: initial } = await setup();
  let s = await store.execute(
    "owner",
    command(initial, {
      type: "createAccount",
      account: {
        ...account,
        id: "reserve",
        name: "Riserva",
        role: "riserva",
        openingBalanceCents: 0,
      },
    }),
    today,
  );
  s = await store.execute(
    "owner",
    command(s, {
      type: "createFund",
      fund: {
        id: "transfer-fund",
        name: "Bici",
        role: "operativo",
        targetCents: 10000,
        targetDate: null,
      },
      openingEntry: {
        id: "transfer-opening",
        fundId: "transfer-fund",
        amountCents: 6000,
        date: today,
        kind: "opening",
      },
    }),
    today,
  );
  s = await store.execute("owner", command(s, { type: "completeSetup" }), today);
  const transfer = command(
    s,
    {
      type: "transferAndAllocateFund",
      movementId: "fund-transfer",
      accountId: "mps",
      destinationId: "reserve",
      fundId: "transfer-fund",
      amountCents: 5000,
      alreadyAllocatedCents: 4000,
    },
    "move-and-allocate",
  );
  io.failNext = true;
  await expect(store.execute("owner", transfer, today)).rejects.toThrow();
  expect((await store.load("owner", "space")).movements).toEqual([]);
  expect((await store.load("owner", "space")).fundEntries).toEqual([]);
  io.loseReply = true;
  await expect(store.execute("owner", transfer, today)).rejects.toThrow("reply lost");
  const count = io.writes.length;
  const loaded = await store.execute("owner", transfer, today);
  expect(io.writes).toHaveLength(count);
  expect(loaded.movements).toHaveLength(1);
  expect(loaded.movements[0]?.fundTransfer).toEqual({
    fundId: "transfer-fund",
    alreadyAllocatedCents: 4000,
  });
  expect(persistentFundBalanceCents(loaded, "transfer-fund", "operativo")).toBe(2000);
  expect(persistentFundBalanceCents(loaded, "transfer-fund", "riserva")).toBe(5000);
  expect(accountBalanceCents(loaded, "mps")).toBe(5000);
  expect(accountBalanceCents(loaded, "reserve")).toBe(5000);
  const feed = [...io.rows.values()].filter(
    (r) => String(r["sk"]).startsWith("F#") && String(r["payload"]).includes("fund-transfer"),
  );
  expect(feed).toHaveLength(2);
});
