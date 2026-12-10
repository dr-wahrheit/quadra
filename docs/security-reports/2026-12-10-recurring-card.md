# Review: card payment methods for recurring expenses

Date: 2026-12-10
Base: a9e84ef
Reviewer: Codex, manual security, quality, architecture and performance review

## Scope and result

Reviewed recurring payment method schema, setup selector, guided payment entry, account forecast and tests. No blocking security findings in the reviewed diff. This is a manual review, not an exhaustive or automated security scan.

## Checks

- Optional nullable cardId preserves old documents. Explicit card rules validate an active card and its physical debit account inside the authenticated workspace; strict schemas, safe cents, civil dates, version checks and idempotent receipts remain authoritative.
- Bank movements cannot pay card-only rules; card purchases must match the configured card. Existing rules without an explicit method retain compatibility. Duplicate occurrence checks span bank and card entries.
- Guided payment selects the configured card, and a missing virtual fund remains null. A card purchase replaces the reserved recurring occurrence; the bank statement settlement does not create another expense. Bank forecasts use the statement debit date.
- Changing the debit account of a card linked to active recurring rules is rejected, preventing dangling account agreement. Disabling a card does not erase future commitments.
- No new IAM permissions, infrastructure, external URLs, secrets, dependency changes or banking operations. The existing backend transaction persists the additional field atomically; adapter retry/reload tests cover it.

## Validation

206 tests passed in 23 files; TypeScript passed; lint zero errors and eight pre-existing warnings; AWS_BRANCH=main production build passed; git diff --check passed. Browser verified the card under recurring payment methods and cancelled without writing user data. No production financial records were modified for testing.

## Deployment

Backend and frontend deploy together through main. Post-setup management is deliberately excluded from this first commit and will follow separately. Reload existing tabs after deployment.
