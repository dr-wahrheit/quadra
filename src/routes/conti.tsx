import { createFileRoute } from "@tanstack/react-router";
import { Accounts } from "@/features/finance/accounts";
export const Route = createFileRoute("/conti")({
  head: () => ({
    meta: [
      { title: "Quadra · I tuoi conti" },
      {
        name: "description",
        content:
          "Saldi, capitale operativo e in riserva, accessibilità e verifiche dei tuoi conti.",
      },
      { property: "og:title", content: "Quadra · I tuoi conti" },
      {
        property: "og:description",
        content: "Distingui dove si trova il denaro, il suo ruolo e quando puoi accedervi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Accounts,
});
