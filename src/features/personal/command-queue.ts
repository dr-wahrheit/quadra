import { financeCommandSchema, type FinanceCommand } from "../finance/persistence";
export function commandQueue(owner: string) {
  const key = `quadra:pending:${owner}`;
  return {
    read(): FinanceCommand | null {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      return financeCommandSchema.parse(JSON.parse(raw));
    },
    write(command: FinanceCommand) {
      sessionStorage.setItem(key, JSON.stringify(financeCommandSchema.parse(command)));
    },
    clear() {
      sessionStorage.removeItem(key);
    },
  };
}
