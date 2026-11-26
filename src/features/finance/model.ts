export type Role = "operativo" | "riserva";
export type Access = "immediata" | "differita" | "vincolata";
export type Account = {
  id: string;
  name: string;
  short: string;
  color: string;
  balance: number;
  role: Role;
  access: Access;
  verified: string | null;
};
export type Fund = {
  id: string;
  name: string;
  icon: string;
  role: Role;
  target: number;
  date: string;
  contribution: number;
};
export type FundEntry = {
  id: string;
  fundId: string;
  amount: number;
  kind: "allocazione" | "utilizzo" | "rilascio";
  date: string;
  transactionId: string | null;
};
export type Transaction = {
  id: string;
  description: string;
  amount: number;
  accountId: string;
  destinationId: string | null;
  fundId: string | null;
  date: string;
  kind: "uscita" | "entrata" | "trasferimento" | "rettifica";
  status: "pending" | "confirmed" | "reconciled";
  category: string;
  origin: "manuale" | "importazione CSV";
};
export type Installment = {
  id: string;
  amount: number;
  date: string;
  paid: boolean;
  covered: number;
};
export type Snapshot = {
  id: string;
  accountId: string;
  date: string;
  registered: number;
  observed: number;
  reason: string;
};
export type FinanceState = {
  accounts: Account[];
  funds: Fund[];
  entries: FundEntry[];
  transactions: Transaction[];
  installments: Installment[];
  snapshots: Snapshot[];
};
export const DEMO_DATE = "2026-11-25";
export const euro = (value: number, decimals = 0) =>
  new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    useGrouping: "always",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
export const shortDate = (value: string) =>
  new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" }).format(
    new Date(`${value}T12:00:00`),
  );
const money = (n: number) => Math.round(n * 100) / 100;
const id = () => crypto.randomUUID();
export function initialState(): FinanceState {
  return {
    accounts: [
      {
        id: "mps",
        name: "MPS",
        short: "M",
        color: "mps",
        balance: 2100,
        role: "operativo",
        access: "immediata",
        verified: "2026-11-24",
      },
      {
        id: "n26",
        name: "N26",
        short: "N26",
        color: "n26",
        balance: 1200,
        role: "operativo",
        access: "immediata",
        verified: "2026-11-22",
      },
      {
        id: "satispay",
        name: "Satispay disponibile",
        short: "S",
        color: "satispay",
        balance: 220,
        role: "operativo",
        access: "immediata",
        verified: null,
      },
      {
        id: "cash",
        name: "Contanti",
        short: "€",
        color: "cash",
        balance: 100,
        role: "operativo",
        access: "immediata",
        verified: "2026-11-20",
      },
      {
        id: "satispay-reserve",
        name: "Satispay remunerato",
        short: "S",
        color: "satispay-reserve",
        balance: 800,
        role: "riserva",
        access: "differita",
        verified: "2026-11-18",
      },
      {
        id: "santander",
        name: "Santander IoPosso",
        short: "SA",
        color: "santander",
        balance: 3000,
        role: "riserva",
        access: "differita",
        verified: "2026-11-18",
      },
      {
        id: "coop",
        name: "Coop",
        short: "C",
        color: "coop",
        balance: 1000,
        role: "riserva",
        access: "differita",
        verified: "2026-11-18",
      },
    ],
    funds: [
      {
        id: "vacanze",
        name: "Vacanze",
        icon: "palmtree",
        role: "operativo",
        target: 1000,
        date: "2027-06-01",
        contribution: 80,
      },
      {
        id: "assicurazione",
        name: "Assicurazione auto",
        icon: "car",
        role: "operativo",
        target: 600,
        date: "2027-02-15",
        contribution: 60,
      },
      {
        id: "gas",
        name: "Gas e utenze",
        icon: "flame",
        role: "operativo",
        target: 300,
        date: "2026-12-27",
        contribution: 50,
      },
      {
        id: "scuola",
        name: "Scuola",
        icon: "book",
        role: "operativo",
        target: 400,
        date: "2027-01-15",
        contribution: 40,
      },
      {
        id: "trasporti",
        name: "Trasporti",
        icon: "train",
        role: "operativo",
        target: 200,
        date: "2026-12-31",
        contribution: 30,
      },
      {
        id: "emergenze",
        name: "Emergenze",
        icon: "shield",
        role: "riserva",
        target: 3000,
        date: "2027-12-31",
        contribution: 100,
      },
    ],
    entries: ["vacanze", "assicurazione", "gas", "scuola", "trasporti", "emergenze"].map(
      (fundId, i) => ({
        id: `opening-${fundId}`,
        fundId,
        amount: [400, 350, 180, 220, 120, 1800][i] ?? 0,
        kind: "allocazione",
        date: "2026-11-01",
        transactionId: null,
      }),
    ),
    transactions: [
      {
        id: "t1",
        description: "Spesa al supermercato",
        amount: 56.8,
        accountId: "n26",
        destinationId: null,
        fundId: null,
        date: "2026-11-24",
        kind: "uscita",
        status: "confirmed",
        category: "Alimentari",
        origin: "manuale",
      },
      {
        id: "t2",
        description: "Stipendio",
        amount: 1850,
        accountId: "mps",
        destinationId: null,
        fundId: null,
        date: "2026-11-23",
        kind: "entrata",
        status: "reconciled",
        category: "Lavoro",
        origin: "manuale",
      },
      {
        id: "t3",
        description: "Caffè e colazione",
        amount: 4.5,
        accountId: "satispay",
        destinationId: null,
        fundId: null,
        date: "2026-11-23",
        kind: "uscita",
        status: "confirmed",
        category: "Ristorazione",
        origin: "manuale",
      },
      {
        id: "t4",
        description: "Giroconto",
        amount: 200,
        accountId: "mps",
        destinationId: "n26",
        fundId: null,
        date: "2026-11-21",
        kind: "trasferimento",
        status: "reconciled",
        category: "Trasferimento",
        origin: "manuale",
      },
      {
        id: "t5",
        description: "Klarna · rata 1 di 3",
        amount: 100,
        accountId: "n26",
        destinationId: null,
        fundId: null,
        date: "2026-11-02",
        kind: "uscita",
        status: "reconciled",
        category: "Rate",
        origin: "manuale",
      },
    ],
    installments: [
      { id: "i1", amount: 100, date: "2026-11-02", paid: true, covered: 0 },
      { id: "i2", amount: 100, date: "2026-12-02", paid: false, covered: 0 },
      { id: "i3", amount: 100, date: "2027-01-02", paid: false, covered: 0 },
    ],
    snapshots: [],
  };
}
export function fundBalance(state: FinanceState, fundId: string) {
  return money(
    state.entries.filter((e) => e.fundId === fundId).reduce((sum, e) => sum + e.amount, 0),
  );
}
export function totals(state: FinanceState) {
  const operating = money(
    state.accounts.filter((a) => a.role === "operativo").reduce((s, a) => s + a.balance, 0),
  );
  const reserve = money(
    state.accounts.filter((a) => a.role === "riserva").reduce((s, a) => s + a.balance, 0),
  );
  const fundsOperating = money(
    state.funds
      .filter((f) => f.role === "operativo")
      .reduce((s, f) => s + fundBalance(state, f.id), 0),
  );
  const fundsReserve = money(
    state.funds
      .filter((f) => f.role === "riserva")
      .reduce((s, f) => s + fundBalance(state, f.id), 0),
  );
  const debt = money(state.installments.filter((i) => !i.paid).reduce((s, i) => s + i.amount, 0));
  const uncovered = money(
    state.installments.filter((i) => !i.paid).reduce((s, i) => s + i.amount - i.covered, 0),
  );
  const immediate = money(
    state.accounts.filter((a) => a.access === "immediata").reduce((s, a) => s + a.balance, 0),
  );
  return {
    operating,
    reserve,
    fundsOperating,
    fundsReserve,
    debt,
    uncovered,
    immediate,
    assets: money(operating + reserve),
    netWorth: money(operating + reserve - debt),
    free: money(operating - fundsOperating - uncovered),
  };
}
export type MovementInput = {
  kind: "uscita" | "entrata" | "trasferimento";
  accountId: string;
  destinationId: string;
  fundId: string;
  amount: number;
  description: string;
  date: string;
  category: string;
};
export function addMovement(state: FinanceState, input: MovementInput): FinanceState {
  const account = state.accounts.find((a) => a.id === input.accountId);
  if (!account) throw new Error("Seleziona un conto.");
  if (!Number.isFinite(input.amount) || input.amount <= 0)
    throw new Error("Inserisci un importo maggiore di zero.");
  if (!input.description.trim()) throw new Error("Aggiungi una descrizione.");
  const amount = money(input.amount);
  if (input.kind !== "entrata" && account.balance < amount)
    throw new Error("Il saldo del conto è insufficiente.");
  const destination = state.accounts.find((a) => a.id === input.destinationId);
  if (input.kind === "trasferimento") {
    if (!destination || destination.id === account.id) throw new Error("Scegli due conti diversi.");
    if (destination.role !== account.role)
      throw new Error(
        "Il passaggio tra riserva e operativi richiede una gestione della copertura non ancora definita in M1.",
      );
  }
  const fund = input.fundId ? state.funds.find((f) => f.id === input.fundId) : null;
  if (input.kind === "uscita" && fund) {
    if (fund.role !== account.role)
      throw new Error("Il fondo e il conto devono appartenere allo stesso perimetro.");
    if (fundBalance(state, fund.id) < amount)
      throw new Error(
        `Fondo insufficiente: mancano ${euro(amount - fundBalance(state, fund.id), 2)}. Riduci l’importo o scegli «Senza fondo».`,
      );
  }
  const transaction: Transaction = {
    id: id(),
    description: input.description.trim(),
    amount,
    accountId: account.id,
    destinationId: input.kind === "trasferimento" ? input.destinationId : null,
    fundId: input.kind === "uscita" && fund ? fund.id : null,
    date: input.date,
    kind: input.kind,
    status: "confirmed",
    category: input.kind === "trasferimento" ? "Trasferimento" : input.category,
    origin: "manuale",
  };
  return {
    ...state,
    accounts: state.accounts.map((a) =>
      a.id === account.id
        ? {
            ...a,
            balance: money(a.balance + (input.kind === "entrata" ? amount : -amount)),
            verified: null,
          }
        : input.kind === "trasferimento" && a.id === input.destinationId
          ? { ...a, balance: money(a.balance + amount), verified: null }
          : a,
    ),
    transactions: [transaction, ...state.transactions],
    entries:
      input.kind === "uscita" && fund
        ? [
            ...state.entries,
            {
              id: id(),
              fundId: fund.id,
              amount: -amount,
              kind: "utilizzo",
              date: input.date,
              transactionId: transaction.id,
            },
          ]
        : state.entries,
  };
}
export function allocate(state: FinanceState, fundId: string, amount: number): FinanceState {
  const fund = state.funds.find((f) => f.id === fundId);
  if (!fund || !Number.isFinite(amount) || amount === 0)
    throw new Error("Inserisci un importo valido.");
  const t = totals(state);
  if (amount < 0 && fundBalance(state, fundId) < -amount)
    throw new Error("Non puoi liberare più del saldo del fondo.");
  if (amount > 0 && amount > (fund.role === "operativo" ? t.free : t.reserve - t.fundsReserve))
    throw new Error("Il capitale non ancora destinato è insufficiente.");
  return {
    ...state,
    entries: [
      ...state.entries,
      {
        id: id(),
        fundId,
        amount: money(amount),
        kind: amount > 0 ? "allocazione" : "rilascio",
        date: DEMO_DATE,
        transactionId: null,
      },
    ],
  };
}
export function payInstallment(state: FinanceState, installmentId: string): FinanceState {
  const installment = state.installments.find((i) => i.id === installmentId);
  const account = state.accounts.find((a) => a.id === "n26");
  if (!installment || installment.paid || !account) throw new Error("Rata non disponibile.");
  if (account.balance < installment.amount) throw new Error("Saldo N26 insufficiente.");
  if (installment.covered !== 0)
    throw new Error("Il fondo di copertura di questa rata non è ancora definito.");
  const transaction: Transaction = {
    id: id(),
    description: "Klarna · pagamento rata",
    amount: installment.amount,
    accountId: account.id,
    destinationId: null,
    fundId: null,
    date: DEMO_DATE,
    kind: "uscita",
    status: "confirmed",
    category: "Rate",
    origin: "manuale",
  };
  return {
    ...state,
    accounts: state.accounts.map((a) =>
      a.id === account.id
        ? { ...a, balance: money(a.balance - installment.amount), verified: null }
        : a,
    ),
    installments: state.installments.map((i) =>
      i.id === installment.id ? { ...i, paid: true } : i,
    ),
    transactions: [transaction, ...state.transactions],
  };
}
export function reconcile(
  state: FinanceState,
  accountId: string,
  observed: number,
  date: string,
  reason: string,
): FinanceState {
  const account = state.accounts.find((a) => a.id === accountId);
  if (!account || !Number.isFinite(observed)) throw new Error("Inserisci un saldo valido.");
  if (date !== DEMO_DATE)
    throw new Error(
      "Nel prototipo puoi verificare il saldo corrente al 25 novembre 2026. Il confronto storico richiede un saldo ricostruito.",
    );
  const difference = money(observed - account.balance);
  if (difference !== 0 && !reason.trim()) throw new Error("La rettifica richiede una motivazione.");
  if (difference < 0) {
    const t = totals(state);
    const remaining = (account.role === "operativo" ? t.operating : t.reserve) + difference;
    const committed =
      account.role === "operativo" ? t.fundsOperating + t.uncovered : t.fundsReserve;
    if (remaining < committed)
      throw new Error(
        "La rettifica lascerebbe impegni non coperti. Controlla prima fondi e movimenti.",
      );
  }
  const transaction: Transaction = {
    id: id(),
    description: `Rettifica saldo · ${reason.trim()}`,
    amount: difference,
    accountId,
    destinationId: null,
    fundId: null,
    date,
    kind: "rettifica",
    status: "reconciled",
    category: "Riconciliazione",
    origin: "manuale",
  };
  return {
    ...state,
    accounts: state.accounts.map((a) =>
      a.id === accountId ? { ...a, balance: money(observed), verified: date } : a,
    ),
    transactions: difference !== 0 ? [transaction, ...state.transactions] : state.transactions,
    snapshots: [
      {
        id: id(),
        accountId,
        date,
        registered: account.balance,
        observed: money(observed),
        reason: reason.trim(),
      },
      ...state.snapshots,
    ],
  };
}
