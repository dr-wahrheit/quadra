import { createFileRoute } from "@tanstack/react-router";
import { Movements } from "@/features/finance/movements";
export const Route = createFileRoute("/movimenti")({
  head: () => ({
    meta: [
      { title: "Quadra · I tuoi movimenti" },
      {
        name: "description",
        content:
          "Consulta e registra spese, entrate e trasferimenti. Cerca e filtra per conto, tipo e stato.",
      },
      { property: "og:title", content: "Quadra · I tuoi movimenti" },
      {
        property: "og:description",
        content: "Tutti i movimenti reali, distinti dalle scadenze e dalle allocazioni virtuali.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Movements,
});
