# Security review: finance workflows and automatic allocations

Date: 2026-12-09
Branch: feature/quadra-ux-refinement
Base: origin/main at 378b2bf
Reviewer: Codex, manual security, quality, architecture and performance review

## Scope

Reviewed new card billing, two opening periods, settlement/reversal logic, periodic top-ups, automatic virtual fund allocations, summaries, client synchronization, DynamoDB groups/feed projections, static favicon assets and supporting tests/documentation. Existing Cognito/AppSync identity verification, owner-derived partition keys and conditional transactions remain in use. No infrastructure, IAM, authentication, dependency manifest or lockfile changes.

## Result

Security readiness: CLEAR for the manually reviewed diff. No critical, high or decision-required medium findings identified. The codex-security automated scanner is unavailable in this session and was not run; this report is not an automated scan or penetration test.

## Findings and checks

- New operations use strict schemas, safe integer cents and civil dates. Referenced accounts and funds must belong to the loaded authenticated workspace and appropriate group. No caller-supplied owner or server date is accepted.
- Card purchases reserve debt immediately; full statement settlement replaces debt with a physical debit. Funding use is recorded once. Initial closed/current periods retain separate deadlines; later purchases in the imported current period join its deadline. Duplicate settlement and already-reconciled reversal are rejected.
- Top-ups preserve assets through separate sent/received states and reject repeat occurrences or receipt. Reversals retain records and are blocked after reconciliation. No operation sends a real banking instruction.
- Fund allocations use server Europe/Rome time, nominal coverage in the fund's group, deterministic plan/occurrence ledger IDs, an atomic plan watermark, conditional version and receipt. Uncovered quotas remain pending. A batch applies at most 25 entries, keeping ordinary combined commands below the existing transaction action cap. Empty accruals perform no writes. No periodic cloud worker is introduced.
- The client pauses automatic commands while a request outcome is uncertain; it reuses the saved request for explicit retry. Definitive conflicts reload state. Opening/focus/day-change refreshes use the existing request mutex. Backend checks remain authoritative if client time or state is stale.
- Existing documents default new groups to empty. New writes preserve old ledger records. No schema migration, data deletion, new public endpoint, secret or generated AWS outputs are part of these commits.
- Financial summaries reuse the finance module. Long installment plans render on demand in groups of 25. The application still loads the full personal workspace; this pre-existing scaling limit remains.
- SVG favicon contains static shapes only, with local ICO and PNG fallbacks; no remote assets or executable SVG content.

## Validation

185 tests passed, including card coverage/settlements, initial periods, recurring-payment deduplication, top-up transit, fund quotas, arrears, insufficient group coverage, concurrent devices, no-op writes, uncertain responses and UI lifecycle. TypeScript and AWS_BRANCH=main production build passed. Lint: zero errors and eight pre-existing Fast Refresh warnings. Diff whitespace check passed. Development deployment succeeded and only updated the existing finance function. Browser checks observed quota fields and favicon links without saving test records in the user's workspace.

## Dependency hygiene

No manifests or lockfiles changed. No fresh dependency audit was run for this diff.

## Residual risk

Deploy the backend and frontend together and refresh existing tabs after publication. Authenticated production workflow verification remains with the user; no real records are created for release validation. Production data is not copied from development. Scheduled virtual allocations begin only after setup completion and require an explicitly configured plan; changing/disabling a plan stops its outstanding unallocated quotas while preserving prior ledger entries. Existing backup verification limitations remain outside this diff.
