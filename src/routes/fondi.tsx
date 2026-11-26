import { createFileRoute } from "@tanstack/react-router";
import { Funds } from "@/features/finance/funds";
export const Route = createFileRoute("/fondi")({
  head: () => ({
    meta: [
      { title: "Quadra · Ogni euro, uno scopo" },
      {
        name: "description",
        content:
          "Destina e libera denaro per obiettivi e spese, con copertura operativa o in riserva.",
      },
      { property: "og:title", content: "Quadra · I tuoi fondi" },
      {
        property: "og:description",
        content:
          "Tieni traccia degli obiettivi e delle allocazioni virtuali senza spostare denaro tra conti.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Funds,
});
