# Submission Evidence Checklist

This checklist distinguishes documented or owner-reported results from artifacts retained in the repository. It does not claim that any test, database operation, screenshot capture, or external integration was performed while preparing this document.

## GitHub history

- [x] The latest documentation commit previously verified on `origin/main` is `696fae448595204368904e538081af56c129bbaf` (`docs: complete setup and demonstration guides`).
- [x] The visible recent history also includes `5d4e739` (`Add reproducible PostgreSQL setup`) and `eddf86b` (`Initial commit`).
- [x] This evidence checklist is included with the documentation submission. Use Git history to verify the resulting commit and push status.

## Clean-install PostgreSQL validation

- [x] The project documentation records a clean-install verification using an isolated PostgreSQL 17.11 cluster: restore completed, all 17 migrations were reported applied, 35 application tables and 10,000 seats/inventory rows were reported present, and the synthetic match and four prices were reported visible through the frontend. See the [database verification notes](../database/README.md).
- [ ] A sanitized restore transcript, query output, or CI artifact for these checks was not found in the repository. The README is a narrative record, not a retained machine-readable run log.
- [x] The recorded clean-install run did not use existing development, test, or production databases, and did not exercise payment or email delivery.

## Flyway migration validation

- [x] The current migration source contains 17 scripts: V1–V16 plus V5_1. The clean-install documentation reports that all 17 applied.
- [ ] The tracked backend [runtime validation report](../stadium-ticketing-backend/runtime-validation-report.md) describes older database-test evidence through V15 and explicitly says that evidence predates V16. Do not use those older test reports as proof of V16 execution.
- [ ] No standalone Flyway command transcript or schema-history export was found in the repository. The clean-install migration result is documented, but its raw output is not retained here.

## Frontend tests

- [x] The recorded result is **68 tests across 21 files passed**; it is stated in the [database verification notes](../database/README.md).
- [ ] No saved frontend test-run report or CI artifact was found in the repository. Treat the count as a documented result, not a report independently rechecked for this submission.

## Backend test history

Keep the following validation runs separate; do not add their counts together or present the later blocked attempt as a successful run.

- [x] **Earlier pass, reported by the project owner:** 106 tests passed with zero failures and zero errors.
- [ ] **Evidence discrepancy:** the tracked [runtime validation report](../stadium-ticketing-backend/runtime-validation-report.md) instead identifies a 79-test pre-audit pass. The original output supporting the separate 106-test pass was not found in the repository; attach or reconcile the original run artifact before treating that count as independently evidenced.
- [x] **Later attempt, not successful:** the tracked runtime report records 106 tests attempted, with 46 database application-context errors because the required test database credentials/configuration were unavailable. It reports no assertion failures, but the context errors mean this attempt did not pass.
- [ ] The runtime report also notes that its database-backed test evidence predates V16. The current backend must **not** be described as fully regression-verified based on these results.

## Screenshots and demonstration artifacts

- [ ] No application screenshots or demonstration video were found in the repository.
- [ ] Capture safe screenshots using synthetic data, with no personal information, credentials, tokens, or unredacted QR values:
  - Public match discovery and the synthetic fixture.
  - Match detail, the four ticket classes, and the seat map/availability.
  - Customer registration and a reservation/checkout review screen, using a local demonstration account; stop before submitting payment unless an authorized sandbox is deliberately configured.
  - Ticket detail and QR/PDF only if a valid demonstration ticket is available; redact the QR token in submission copies.
  - Gate scanner and scan result only with an authorized gate account and valid demonstration ticket.
  - Role-appropriate administration, wallet, and loyalty screens using configured accounts; show zero/empty balances honestly when applicable.
  - Refund management only if an eligible demonstration payment and finance account exist. The frontend has no customer refund-request form.

## Accounts and external integrations

- [x] The seed contains no customer or staff accounts, payment records, tickets, QR codes, or wallet/loyalty balances.
- [ ] Customer-only flows require a locally registered synthetic customer. Staff flows require the appropriate configured role; the first super administrator must be provisioned locally.
- [ ] Password-reset email requires SMTP configuration and an accessible test mailbox.
- [ ] M-Pesa checkout/reversal demonstrations require authorized Safaricom sandbox settings and reachable HTTPS callbacks. No simulated-success path is supported; do not use live payment credentials.
- [ ] Ticket/QR and gate-scan demonstrations require a ticket issued after confirmed payment, plus a gate role and camera permission where scanning is used.
- [ ] Refund workflow demonstration requires an eligible payment and finance authorization. Customer request submission is API-only in the current frontend.

## Architecture and documentation

- [x] Architecture is described in the new [architecture document](ARCHITECTURE.md) and the [root README](../README.md).
- [x] Setup and workflow documentation exists in the [database guide](../database/README.md), [backend README](../stadium-ticketing-backend/README.md), [frontend README](../stadium-ticketing-frontend/README.md), and [demonstration guide](DEMONSTRATION_GUIDE.md).
- [ ] Screenshots and raw test/restore evidence listed above remain to be captured or attached if required by the submission rubric.
