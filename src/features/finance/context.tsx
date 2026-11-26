import { createContext, useContext, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { initialState, type FinanceState } from "./model";
type FinanceContextValue = {
  state: FinanceState;
  update: (fn: (state: FinanceState) => FinanceState, message: string) => boolean;
  reset: () => void;
};
const FinanceContext = createContext<FinanceContextValue | null>(null);
export function FinanceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(initialState);
  const update = (fn: (s: FinanceState) => FinanceState, message: string) => {
    try {
      const next = fn(state);
      setState(next);
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Operazione non riuscita.");
      return false;
    }
  };
  return (
    <FinanceContext.Provider
      value={{
        state,
        update,
        reset: () => {
          setState(initialState());
          toast.success("Dati dimostrativi ripristinati");
        },
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}
export function useFinance() {
  const value = useContext(FinanceContext);
  if (!value) throw new Error("FinanceProvider missing");
  return value;
}
