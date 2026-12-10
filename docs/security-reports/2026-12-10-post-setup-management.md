# Review: post-setup management

Date: 2026-12-10
Branch: feature/quadra-ux-refinement
Base: 904c078 (origin/main)
Reviewer: Codex, manual security, quality, architecture and performance review

## Scope and result

Reviewed operational commands, shared setup/management editors, authenticated route, recurrence projections and persistence tests. No blocking findings in the reviewed diff. This is a manual review; the codex-security automated scan is unavailable in this session and was not executed. Security readiness: CLEAR within the reviewed scope.

## Checks

- New commands retain server-derived ownership and date, strict schemas, expected-version checks and idempotent receipts. Post-setup commands require completed onboarding; draft-only commands remain blocked after completion.
- Account opening balance, date, currency and group are immutable. Fund group and previous ledger entries are preserved. New fund allocations use today's ledger rather than rewriting opening entries.
- Any installment ever linked to a movement, including a reversed payment, must remain unchanged. Future changes validate unique identifiers, dates and account/fund references; persisted snapshots and movements are not rewritten.
- Recurrence revisions close the previous version and create a fresh identifier atomically. Client commands cannot supply endedOn or replacesId. Forecasts and payment validation respect the closure date. Retry and injected-failure tests cover atomicity.
- Existing authenticated UI and dialogs are reused; the new route does not bypass login. No new external requests, secrets, IAM permissions, dependencies, services or scheduled jobs. No production financial records were modified for testing.
- Performance: existing workspace transaction and size limits apply. No new cloud queries or background scans. Paid installment rows remain fixed while equal future installments can be edited in bulk.

## Validation

- npm run test: 215 tests passed in 24 files.
- npm run lint: zero errors, eight existing Fast Refresh warnings.
- npx tsc --noEmit: passed.
- AWS_BRANCH=main npm run build: passed.
- git diff --check: passed.
- No dependency manifest or lockfile changes; no new dependency audit performed.

## Limits and deployment

Backend and frontend must deploy together. Removal of accounts or funds with history/references and loans with payment history remains blocked. Recurrence interruption does not cancel the external subscription. Account corrections use reconciliation; fund allocation/quota changes use the existing Salvadanai workflow. This review is not an exhaustive security assessment or an authenticated production write test.
