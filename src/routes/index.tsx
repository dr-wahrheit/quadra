import { createFileRoute } from "@tanstack/react-router";
import { Overview } from "@/features/finance/overview";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Quadra · Il tuo denaro, oggi" },
      {
        name: "description",
        content:
          "Denaro libero, patrimonio netto, fondi e prossime rate nella tua panoramica personale.",
      },
      { property: "og:title", content: "Quadra · Il tuo denaro, oggi" },
      {
        property: "og:description",
        content: "Una visione chiara dei tuoi conti, del denaro già destinato e degli impegni.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Overview,
});
