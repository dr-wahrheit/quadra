## Repository corrente

Il repository principale di Quadra è `dr-wahrheit/quadra` (`origin`). Il remote `lovable` conserva il repository di origine del prototipo: non effettuare push verso quel remote senza istruzioni esplicite. Il blocco Lovable seguente proviene dal progetto originale; la sincronizzazione automatica non è configurata per il nuovo repository. Il backend corrente è Amplify Gen 2.

<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Prototype architecture

- Keep finance calculations and ledger transitions in the browser-safe finance model module and test concrete financial invariants; presentation must not duplicate the financial engine.
- Share demo state through the root finance provider, with no persistent storage or bank calls; this proposal must remain safe to explore and resets on reload.
- Use distinct TanStack content routes for the five areas and shared dialog workflows for quick actions; this keeps mobile navigation and direct page access consistent.
- Reserve uncovered recurring expenses in a rolling 30-calendar-day window, starting on the demo date and ending 29 days later. Payments must link to an occurrence to replace, not duplicate, its reservation.
- Track reserve-to-operating withdrawals as requested, in transit, then received. Requested money stays in its source balance; sent money becomes a separate reserve asset in transit; only receipt credits the destination and increases operating free cash. All steps require manual confirmation, with no bank calls.
- Keep all visual roles and account/fund identities in the global semantic design tokens; data-driven SVG dimensions are the only variable visual geometry.

## Quadra development checks

- Run `npm run test`, `npm run lint` and `npm run build` for behavior changes. `npx tsc --noEmit` verifies types without editing generated routes.
- Keep changes local until explicitly authorized to commit/push. Publish authorized changes to the Quadra origin; the legacy Lovable remote is separate.
- Current UX decisions: preserve the existing design, put upcoming payments and unverified balances before compact account/fund previews, use the Quadra name, and keep account colors consistent. Do not persist demo state.
