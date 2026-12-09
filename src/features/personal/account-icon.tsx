import { Landmark, Wallet } from "lucide-react";
import type { PersistentWorkspace } from "../finance/persistence";
import { accountColorStyle } from "./account-color-style";

type Account = PersistentWorkspace["accounts"][number];

export function AccountIcon({ account }: { account: Pick<Account, "access" | "color"> }) {
  const label = {
    immediata: "Disponibilità immediata",
    differita: "Disponibilità differita",
    vincolata: "Disponibilità vincolata",
  }[account.access];
  return (
    <span
      className="account-access-icon"
      style={accountColorStyle(account.color)}
      role="img"
      aria-label={label}
      title={label}
    >
      {account.access === "immediata" ? (
        <Wallet size={20} aria-hidden="true" />
      ) : account.access === "vincolata" ? (
        <Landmark size={20} aria-hidden="true" />
      ) : (
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m9 7-2-4h10l-2 4M8 7h8M9 7c-2 3-6 6-6 10a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4c0-4-4-7-6-10" />
          <circle cx="12" cy="15" r="3" />
          <path d="M12 14v2" />
        </svg>
      )}
    </span>
  );
}
