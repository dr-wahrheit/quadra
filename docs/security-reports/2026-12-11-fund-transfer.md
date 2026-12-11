# Review: transfer cash and fund allocations together

Date: 2026-12-11
Branch: feature/quadra-ux-refinement
Base: 5b1ff43 (origin/main)
Reviewer: Codex, manual security, quality, architecture and performance review

## Scope and result

Reviewed the transfer command, per-group fund ledger and availability, spending and reversal paths, shared selectors, responsive transfer form and persistence tests. No blocking findings in the reviewed diff. Security readiness: CLEAR within this scope. The codex-security automated scan is unavailable in this session and was not executed; this is a manual review, not an exhaustive security assessment.

## Checks

- Server-derived owner and date, strict schemas, safe integer cents, version checks and idempotent receipts remain authoritative. The command requires completed onboarding and active accounts/fund within the authenticated workspace.
- Transfer metadata is server-written and is not accepted through generic movement input. Existing allocated money must exist in the source group; the selected account must have sufficient physical balance after existing withdrawal holds. Final validation protects all other commitments.
- Legacy ledger entries retain the original fund group. Explicit group entries permit partial coverage transfers without rewriting openings or metadata. Only newly allocated money increases the fund total. Expenses, card purchases and commitments consume coverage from the payment account's group.
- Movement and ledger changes share the existing atomic transaction. Tests cover failed writes, lost replies, retries, projections to both accounts, and absence of partial/duplicate allocations.
- Reversals restore account and group balances together, reject reconciled transfers and prevent reuse of already-spent coverage. Historical records are retained; removing a fund with transfer history remains blocked.
- React text rendering and existing authenticated dialogs/client queue are reused. No new HTML sinks, redirects, external requests, secrets, IAM permissions, dependencies, cloud resources or scheduled jobs.
- Performance and architecture: the existing ledger, account feed, workspace version and transaction limits are reused. Coverage scans now distinguish two fixed groups; no new network queries or background scans. Workspace loading and ledger scans remain proportional to history, as in the existing M1 design.

## Validation

- npm run test: 226 tests passed in 25 files.
- npm run lint: zero errors and eight pre-existing Fast Refresh warnings.
- npx tsc --noEmit: passed.
- AWS_BRANCH=main npm run build: passed.
- git diff --check: passed.
- No manifests or lockfiles changed; no new dependency audit performed.

## Deployment and limits

Frontend and backend must deploy together. Existing tabs must reload to understand the new optional persisted fields. The action records only transfers already received, dated today, and does not send bank instructions. Periodic fund contributions retain their original source group and remain virtual. Production smoke checks are read-only; no real financial records are changed for testing.
