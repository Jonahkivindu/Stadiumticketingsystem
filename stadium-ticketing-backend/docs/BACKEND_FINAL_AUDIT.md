# Backend Final Audit

## Audit status

**Conditional sign-off (historical audit snapshot).** At the time of this audit, the canonical chain was V1–V15 plus V5_1; older V28–V33 references did not apply. The Surefire reports identified `stadium_ticketing_test`, validated 16 migrations, and reported schema version 15. The supplied Flyway history also showed V1–V15 successful. `AdminOperationsIntegrationTests` passed 6/6 and `PaymentRefundIntegrationTests` passed 11/11 (17/17 total, `BUILD SUCCESS`). The post-audit full Maven suite had not run.

The current source tree now also contains V16 (`allow_multiple_tickets_per_match.sql`), for 17 migration scripts total. The test and Flyway evidence in this audit predates V16 and does not establish that V16 has been applied to any database.

The user-provided pre-audit Maven result was **79 tests, 0 failures, 0 errors, 0 skipped; BUILD SUCCESS**; it predates the audit changes. A later focused run reported `AdminOperationsIntegrationTests` 6/6 and `PaymentRefundIntegrationTests` 11/11, with the Surefire output naming `stadium_ticketing_test`, Flyway schema version 15, and 16 validated migrations. The current execution runner does not have the database credentials, so the complete post-audit suite remains unverified.

The V15 migration was applied through the user's test-run process to `stadium_ticketing_test`; the Surefire output confirms the test datasource. No other database was used. No database was reset, dropped, or recreated. No real M-Pesa request was sent.

## Scope and evidence

Reviewed payment initiation and reconciliation, refund approval and callback processing, reservation and seat inventory locking, role checks, login throttling, JWT handling, QR-token encryption, reporting queries, database migrations, test-database safeguards, and the existing frontend/runtime documentation.

The test configuration remains pinned to `stadium_ticketing_test`, with `TestDatabaseConfiguration` rejecting other database names. The latest Surefire integration reports confirm that target; no other database was used.

## Findings and disposition

| Status / severity | Finding | Disposition |
|---|---|---|
| Resolved | A Daraja reversal callback could arrive before the approval response's conversation IDs were committed. The old callback path returned 404 and did not retain the payload, relying on provider retry behavior. | Added durable refund-callback inbox processing and replay. V15 is recorded as successful on the test database; refund integration tests passed 11/11. |
| Resolved | Admin seat deactivation and customer reservation used different locks. A reservation could claim inventory while the admin action checked stale availability, leaving an `UNAVAILABLE` seat with a `HELD` inventory row. | Both paths now lock the physical seat first, then reservation locks match inventory. `AdminOperationsIntegrationTests` passed 6/6 on the guarded test datasource. |
| Resolved | Provider reversal transaction IDs were checked in application code but not uniquely constrained, allowing concurrent refunds to record the same external transaction. | V15's duplicate preflight and partial unique index were applied successfully; the migration-dependent refund integration tests passed. |
| Medium | Manual payment reconciliation held a database transaction during the Daraja query. | Split the operation into short preparation and result transactions around an untransactional provider call. Added a unit test asserting the query runs outside a transaction. |
| Medium | The stadium migration verifies the single `stadium_id = 1` data state at migration time, but the schema does not prevent a later direct insert of another stadium. There is no application endpoint to create one. | Outstanding schema-hardening recommendation. No migration was added for this item. |
| Medium | Login throttling uses an in-process map. Limits are not shared across replicas or restarts. | Documented deployment-level rate limiting remains necessary; no shared-store dependency was introduced. |
| Medium | Several administrative, payment, refund, wallet, and history collection endpoints are unpaged. | Scale/performance risk; pagination would change API contracts and was not included in this narrow audit. |
| Medium | Processed callback inbox rows have no retention policy. Pending rows must not be purged, but processed payloads will accumulate. | Define monitored retention/archival for processed STK and reversal callbacks before sustained production use. |
| Medium | QR ciphertext encryption derives its key from the JWT signing secret. Rotating that secret can make already-issued encrypted QR values undecryptable. | Requires a keyring/rotation plan that preserves existing tokens; not changed without a migration and operational rollout plan. |
| Low | The JWT filter catches every `RuntimeException`, converting data-layer or configuration failures into an anonymous request. This does not grant access, but can obscure operational failures. | Recommended follow-up: catch token-specific parsing failures and allow infrastructure exceptions to surface. |
| Low | The legacy summary reports `netRevenueKes` after completed refund value, including returned wallet and loyalty value. | The current API guide describes this calculation; finance/accounting owners should approve the business definition before external financial reporting. |

No exploitable authorization bypass was confirmed in the reviewed paths. Finance refund approval/execution remains restricted to `FINANCE_OFFICER` and `SUPER_ADMIN`; customer support can submit and track refund requests but cannot approve or execute them. The existing role integration test covers the seven staff roles and customer boundaries. No permissions were changed.

## Confirmed controls

- Test datasource URL and startup guard protect the dedicated `stadium_ticketing_test` target.
- STK initiation commits payment preparation before the provider request; the scheduler uses bounded, fair reconciliation selection and performs provider queries outside its claim transaction.
- STK callbacks use a durable inbox. Reversal callbacks now have equivalent persistence and retry handling; V15 is applied on the test database and the focused refund integration class passed.
- Refund completion is idempotent by refund state and preserves separate M-Pesa, ticket-wallet, and loyalty reversals.
- Refund approval commits `PROCESSING` before calling Daraja; uncertain outcomes are not automatically resubmitted.
- Customer refund ownership checks and finance-only approval/rejection/manual resolution remain enforced.
- Batch 4 behaviors (rollover eligibility, ticket class selection, wallet differences, and cancelled-destination requeue) are covered by the pre-audit user-provided suite result; this audit did not independently rerun those database tests.

## Required validation before unconditional sign-off

1. Run the complete Maven suite once after the audit changes. It is currently blocked in this runner because `DB_USERNAME` and `DB_PASSWORD` are unavailable; do not bypass the test datasource guard.
2. In an authorized Daraja sandbox only, verify successful, failed, duplicate, early, and timeout reversal callbacks. No live or sandbox requests were made during this audit.
3. Verify SMTP/password-reset delivery and deployment rate limits separately; neither was covered by the supplied Maven output.

## Files changed in this audit

- `src/main/java/com/stadium_ticketing/service/PaymentRefundCallbackInboxService.java`
- `src/main/java/com/stadium_ticketing/service/PaymentRefundService.java`
- `src/main/java/com/stadium_ticketing/controller/PaymentRefundController.java`
- `src/main/java/com/stadium_ticketing/service/PaymentReconciliationService.java`
- `src/main/java/com/stadium_ticketing/service/PaymentService.java`
- `src/main/java/com/stadium_ticketing/controller/AdminPaymentController.java`
- `src/main/java/com/stadium_ticketing/repository/SeatRepository.java`
- `src/main/java/com/stadium_ticketing/service/ReservationService.java`
- `src/main/java/com/stadium_ticketing/controller/AdminLayoutController.java`
- `src/main/resources/db/migration/V15__durable_refund_callbacks_and_provider_transaction_ids.sql`
- `src/test/java/com/stadium_ticketing/service/PaymentRefundCallbackInboxServiceTests.java`
- `src/test/java/com/stadium_ticketing/service/PaymentRefundServiceTests.java`
- `src/test/java/com/stadium_ticketing/PaymentRefundIntegrationTests.java`
- `src/test/java/com/stadium_ticketing/service/PaymentReconciliationTests.java`
- `src/test/java/com/stadium_ticketing/service/PaymentReconciliationServiceTests.java`
- `src/test/java/com/stadium_ticketing/AdminOperationsIntegrationTests.java`
- `docs/BACKEND_FINAL_AUDIT.md`
- `docs/FRONTEND_API_INTEGRATION_GUIDE.md`
- `README.md`
- `runtime-validation-report.md`
