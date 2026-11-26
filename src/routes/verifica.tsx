import { createFileRoute } from "@tanstack/react-router";
import { Reconciliation } from "@/features/finance/reconciliation";
export const Route = createFileRoute("/verifica")({
  validateSearch: (search: Record<string, unknown>): { conto?: string } =>
    typeof search["conto"] === "string" ? { conto: search["conto"] } : {},
  head: () => ({
    meta: [
      { title: "Quadra · Verifica i saldi" },
      {
        name: "description",
        content:
          "Confronta saldo registrato e osservato. Verifiche e rettifiche motivate restano nello storico.",
      },
      { property: "og:title", content: "Quadra · Verifica i saldi" },
      {
        property: "og:description",
        content: "Riconcilia qualsiasi conto senza modificare silenziosamente il saldo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VerifyPage,
});
function VerifyPage() {
  const { conto } = Route.useSearch();
  return <Reconciliation key={conto ?? "satispay"} initialAccount={conto ?? "satispay"} />;
}
