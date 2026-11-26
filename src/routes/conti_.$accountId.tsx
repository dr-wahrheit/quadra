import { createFileRoute } from "@tanstack/react-router";
import { AccountDetail, type AccountSearch } from "@/features/finance/account-detail";
export const Route = createFileRoute("/conti_/$accountId")({
  validateSearch: (s: Record<string, unknown>): AccountSearch => ({
    q: typeof s["q"] === "string" ? s["q"] : "",
    kind: typeof s["kind"] === "string" ? s["kind"] : "",
    status: typeof s["status"] === "string" ? s["status"] : "",
    period: typeof s["period"] === "string" ? s["period"] : "",
    shown: Math.min(10000, Math.max(25, Math.floor(Number(s["shown"]) || 25))),
  }),
  head: () => ({ meta: [{ title: "Quadra · Dettaglio conto" }] }),
  component: AccountPage,
});
function AccountPage() {
  const navigate = Route.useNavigate();
  return (
    <AccountDetail
      accountId={Route.useParams().accountId}
      search={Route.useSearch()}
      onSearch={(search) => void navigate({ search, replace: true, resetScroll: false })}
    />
  );
}
