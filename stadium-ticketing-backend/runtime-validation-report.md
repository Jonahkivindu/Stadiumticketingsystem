# Runtime Validation Report

**Target:** `stadium-ticketing-backend`

## Current evidence

| Validation | Result | Evidence |
|---|---|---|
| Complete Maven suite before the final audit edits | PASS (user-provided) | 79 tests; 0 failures, 0 errors, 0 skipped; `BUILD SUCCESS` on November 25, 2026. |
| Post-audit backend and test compilation | PASS | `mvnw.cmd -q -DskipTests test-compile`; no database connection. |
| Post-audit focused unit tests | PASS | 18 tests across refund, callback-inbox, and reconciliation service test classes; 0 failures, 0 errors, 0 skipped. |
| Pre-V15 focused database tests | PASS (user-provided) | 41 tests; 0 failures, 0 errors, 0 skipped; Flyway schema version 14. These predate V15. |
| V15 migration-backed regression classes | PASS (Surefire reports) | `AdminOperationsIntegrationTests` 6/6 and `PaymentRefundIntegrationTests` 11/11; 17 total, 0 failures, 0 errors, 0 skipped; `BUILD SUCCESS`. Surefire identifies `stadium_ticketing_test`, Flyway validated 16 migrations and reported schema version 15. |
| Affected integration classes after lifecycle fixes | BLOCKED | Attempted `PaymentRefundIntegrationTests` and `PaymentTicketScanIntegrationTests` only. Both classes stopped at datasource authentication because `DB_USERNAME` and `DB_PASSWORD` were unavailable; 30 tests ran as context errors, 0 assertion failures. |
| Complete Maven suite after audit changes | BLOCKED | Attempted on November 27, 2026. Database-backed contexts could not authenticate because `DB_USERNAME` and `DB_PASSWORD` were unavailable; 106 tests ran, with 46 database-context errors and no assertion failures. |
| Live Daraja/M-Pesa and public callback delivery | UNVERIFIED | No real or sandbox provider requests were made. |
| SMTP/password-reset delivery | UNVERIFIED | No SMTP delivery test was run. |

The 79-test result covers the source state before the final audit changes. The later focused results verify the V15 migration and these two database-backed regression classes only; they do not substitute for the complete post-audit suite.

The current source tree additionally contains V16, making the present migration chain V1–V16 plus V5_1 (17 scripts). All database execution evidence in this report predates V16; no application database was checked or migrated as part of the current documentation work.

## Database safety

- Automated tests are pinned to `jdbc:postgresql://localhost:5432/stadium_ticketing_test`; `TestDatabaseConfiguration` rejects other database names before migrations.
- V15 was applied through the user's Maven test process to `stadium_ticketing_test`; the Surefire log identifies that datasource and schema version 15.
- No other database was accessed. The test database was not reset, dropped, or recreated.
- `stadium_ticketing_fresh`, `stadium_ticketing_dev`, `stadium best`, and `smart_stadium` were not used.
- Daraja is mocked in automated tests; no real M-Pesa request was sent.

## Post-audit changes and validation status

- The source chain covered by the earlier test-database evidence was V1–V15 plus V5_1 and reported schema version 15. The current source also contains V16, which that historical test evidence did not run.
- Reservation creation and admin seat deactivation now lock the same physical seat row first; `AdminOperationsIntegrationTests` passed 6/6.
- Manual Daraja reconciliation now performs the provider query outside the database transaction.
- Focused unit tests cover early reversal-callback retry, duplicate provider transaction rejection, and reconciliation transaction boundaries.

## Remaining validation gate

Run `.\mvnw.cmd test` once from a process with the required test credentials available. Test properties pin the datasource to `stadium_ticketing_test`, and `TestDatabaseConfiguration` rejects other database names. Do not copy credentials into chat or source files.

See [docs/BACKEND_FINAL_AUDIT.md](docs/BACKEND_FINAL_AUDIT.md) for the complete findings, recommendations, and remaining validation gates.

## Superseded historical evidence

The prior November 21 report described 15 tests, `stadium_ticketing_fresh`, and stated that no refund workflow existed. Those statements are obsolete and must not be used as current validation evidence.
