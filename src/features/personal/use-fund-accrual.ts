import { useEffect, useRef, useState, type RefObject } from "react";
import {
  hasFundContributionsToAccrue,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
import { personalToday } from "./client";
import { commandQueue } from "./command-queue";

export function useFundAccrual({
  state,
  loading,
  busy,
  pending,
  lock,
  owner,
  execute,
  refresh,
}: {
  state: PersistentWorkspace | null;
  loading: boolean;
  busy: boolean;
  pending: FinanceCommand | null;
  lock: RefObject<boolean>;
  owner: string;
  execute: (command: FinanceCommand) => Promise<boolean>;
  refresh: () => Promise<void>;
}) {
  const [today, setToday] = useState(personalToday);
  const lastDay = useRef(today);
  const lastAttempt = useRef("");
  useEffect(() => {
    function resume() {
      if (document.visibilityState !== "visible" || pending || loading || lock.current) return;
      lastAttempt.current = "";
      const date = personalToday();
      lastDay.current = date;
      setToday(date);
      void refresh();
    }
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    const timer = window.setInterval(() => {
      if (personalToday() !== lastDay.current) resume();
    }, 60000);
    return () => {
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
      window.clearInterval(timer);
    };
  }, [loading, pending, lock, refresh]);
  useEffect(() => {
    if (
      !state ||
      loading ||
      busy ||
      pending ||
      lock.current ||
      !hasFundContributionsToAccrue(state, today)
    )
      return;
    const key = `${state.id}:${state.version}:${today}`;
    if (lastAttempt.current === key) return;
    lastAttempt.current = key;
    const command: FinanceCommand = {
      id: crypto.randomUUID(),
      workspaceId: state.id,
      expectedVersion: state.version,
      operation: { type: "accrueFundContributions" },
    };
    void execute(command).then(async (success) => {
      if (success || lock.current) return;
      // A transport failure keeps the original command for explicit retry.
      // Only a definitive rejection can refresh and try the newer version.
      try {
        if (!commandQueue(owner).read()) await refresh();
      } catch {
        /* The workspace already reports unreadable pending storage. */
      }
    });
  }, [state, loading, busy, pending, lock, owner, execute, refresh, today]);
}
