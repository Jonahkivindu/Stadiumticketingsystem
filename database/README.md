# PostgreSQL database setup

## Source of truth and safety

The backend schema is defined by the Flyway SQL migrations at `stadium-ticketing-backend/src/main/resources/db/migration`. The current chain is 17 scripts in Flyway order: V1–V16 plus V5_1 (version 5.1). Flyway is enabled by Spring Boot, and Hibernate schema generation is disabled.

There is deliberately no checked-in `schema.sql`. A hand-maintained or concatenated snapshot would duplicate the migrations and could be applied without the matching Flyway history. Use the migrations to create a fresh database. Flyway initializes its own history table and validates migration checksums.

The restore script only connects to a local host and refuses to use an existing database; it never drops or overwrites one. The historical Flyway chain includes `DROP` statements in V10 to remove obsolete team tables/columns, but the restore script applies that chain only after creating a new empty database. `backup.ps1` exports no table rows, and `seed.sql` inserts only synthetic records. No database credentials are stored in these files. Do not use the setup with production systems.

## PostgreSQL and database names

- PostgreSQL 17 is the documented and enforced local version.
- On Windows, install PostgreSQL 17 from the [official PostgreSQL downloads](https://www.postgresql.org/download/windows/). Include the command-line tools and add the installed `bin` directory to `PATH` if the installer does not do so.
- Verify with `psql --version`, `createdb --version`, and `pg_dump --version`. The restore script needs `psql` and `createdb`; the backup script needs `pg_dump`.
- Ensure the local PostgreSQL 17 service is running and note its port before setup. The scripts default to local port `5432`; they never connect to remote hosts.
- The backend development example uses `stadium_ticketing_dev`.
- Automated tests are pinned to `stadium_ticketing_test`; `restore.ps1` refuses that protected database.
- `DATABASE_URL` selects the backend database. For example, its shape is `jdbc:postgresql://localhost:5432/stadium_ticketing_dev`; do not put credentials in the URL.
- A local role used by `restore.ps1` needs `CREATEDB` permission and becomes the new database owner. The backend also needs permission to create/alter the schema for Flyway migrations.

## Schema inventory

The final schema uses PostgreSQL's default `public` schema and has 35 application tables. `teams` is created by V2 and intentionally removed by V10. The final tables are:

| Area | Tables |
|---|---|
| Stadium layout and initialization | `database_setup_check`, `stadiums`, `ticket_classes`, `stands`, `sections`, `seat_rows`, `seats` |
| Matches and ticketing | `matches`, `match_ticket_prices`, `match_seat_inventory`, `customer_match_entitlements`, `reservations`, `payments`, `payment_reconciliations`, `tickets`, `ticket_scans` |
| Accounts and security | `app_users`, `revoked_tokens`, `password_reset_tokens`, `audit_logs` |
| Discounts | `discounts`, `discount_matches`, `discount_ticket_classes` |
| Loyalty | `loyalty_settings`, `loyalty_accounts`, `loyalty_transactions`, `loyalty_point_holds` |
| Refunds and callbacks | `payment_refunds`, `payment_callback_inbox`, `payment_refund_callback_inbox` |
| Ticket wallet and rollover | `ticket_wallet_accounts`, `ticket_wallet_credit_lots`, `ticket_wallet_transactions`, `ticket_wallet_holds`, `ticket_rollovers` |

Important relationships:

- `stadiums` → `stands` → `sections` → `seat_rows` → `seats`; sections also reference `ticket_classes`.
- `matches` reference a stadium. `match_ticket_prices` link matches to ticket classes; `match_seat_inventory` links a match to each seat.
- Entitlements link a customer, match, and optional seat; the seat/match pair is constrained to inventory. Reservations reference the customer, match, seat, inventory, entitlement, and optional discount.
- Payments belong to reservations; tickets reference their reservation, payment, customer, match, seat, and ticket class. Scans reference the attendant and, when available, the ticket and match.
- Discounts use join tables for match and ticket-class eligibility. Loyalty accounts and transactions belong to users/accounts; point and wallet holds reference reservations.
- Refunds reference payments, optional tickets, and requesting/reviewing users. Callback inbox payloads are durably stored as JSONB with a payload hash; they intentionally do not store callback credentials.
- Wallet credit lots, transactions, holds, and rollovers reference their owning wallet, source/destination match, ticket, and/or user as defined by the migrations.

Primary keys, foreign keys, unique constraints, and check constraints are declared in the migrations. Important checks enforce account and staff roles, status enumerations, the 10,000-seat stadium capacity, positive prices, valid reservation/payment totals, valid hold-expiry combinations, wallet balance arithmetic, and refund amounts. V16 removes the old `tickets(customer_id, match_id)` uniqueness restriction; distinct seats can now be ticketed to the same customer for one match while match/seat uniqueness remains. PostgreSQL automatically indexes primary keys and unique constraints; the migrations do not add indexes for every referencing foreign key.

The migrations explicitly create these 23 performance/partial indexes, in addition to indexes created by primary-key and unique declarations:

`idx_inventory_match_status`, `idx_reservation_expiry`, `idx_reservation_customer`, `idx_payment_mpesa_receipt`, `idx_ticket_customer`, `idx_ticket_match_status`, `idx_ticket_scans_match`, `idx_revoked_tokens_expiry`, `idx_password_reset_user`, `idx_pending_payments_reconciliation`, `idx_refund_provider_conversation`, `idx_refund_originator_conversation`, `idx_payment_refunds_status_requested`, `idx_loyalty_refund_adjustments`, `idx_ticket_wallet_available_lots`, `idx_ticket_wallet_transactions_account_time`, `idx_ticket_wallet_refund_once`, `idx_ticket_wallet_adjustment_reference`, `idx_ticket_rollovers_pending`, `idx_pending_payments_fair_reconciliation`, `idx_payment_callback_inbox_ready`, `idx_refund_provider_transaction`, and `idx_payment_refund_callback_inbox_ready`.

The migration chain defines no triggers, standalone sequences, custom types, or extensions. Identity columns create their PostgreSQL-owned sequences. The migrations seed the canonical stadium, four ticket classes, and layout/reference rows (10,000 seats); V6 seeds the singleton loyalty settings row. V11 creates wallet accounts for any customers present at migration time.

## Fresh setup / restore

Install PostgreSQL 17 and its command-line tools (`psql`, `createdb`, and `pg_dump`) and Java 21. Ensure the local server is running. From a PowerShell session at the repository root, run:

```powershell
.\database\restore.ps1 -DatabaseName stadium_ticketing_dev
```

The script:

1. Connects only to `localhost` (or `127.0.0.1`) and confirms the server is PostgreSQL 17.
2. Uses `DB_USERNAME` and `DB_PASSWORD` from the process environment or prompts for the PostgreSQL role/password. Passwords are passed through environment variables, never command-line arguments or files.
3. Refuses if the target database already exists; it does not drop, clear, or overwrite any database.
4. Creates the new database from `template0`, runs `flyway:migrate` against the Flyway migration directory without starting the web application, then applies `seed.sql`.

The default target is `stadium_ticketing_dev`. If that database already exists, choose another **new** local database:

```powershell
.\database\restore.ps1 -DatabaseName stadium_ticketing_demo
```

For a local PostgreSQL service on a non-default port:

```powershell
.\database\restore.ps1 -DatabaseName stadium_ticketing_demo -PgPort 5433
```

The configured PostgreSQL client tools must be on `PATH`. If a migration or seed fails, the script leaves the newly created database in place for inspection; it does not drop it or run cleanup SQL. Inspect the error and choose another new database name for a retry rather than overwriting or dropping a database.

After setup, configure the backend process with `DATABASE_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, and `QR_ENCRYPTION_KEY`. Spring Boot does not load `.env` files automatically. The application-specific environment variable list and secret-generation guidance are in the backend README; no secret values belong in this repository. This setup script does not start the application or make M-Pesa requests.

`seed.sql` adds one published, synthetic upcoming fixture, four example KES prices, and available inventory for its 10,000 seats. It contains no customer accounts, password hashes, personal information, payment records, tickets, callbacks, or credentials. It can be rerun without resetting existing seat state.

## Flyway migrations

The restore script runs the backend Maven Flyway goal against the new database using the version-managed PostgreSQL plugin and JDBC driver. The application also runs and validates the same Flyway chain at startup. Hibernate schema generation is disabled, so do not manually create a parallel schema.

To run the migration goal manually, first set `DATABASE_URL`, `DB_USERNAME`, and `DB_PASSWORD` in the same PowerShell process to point only to a newly created local demo database. Then run:

```powershell
Push-Location .\stadium-ticketing-backend
.\mvnw.cmd flyway:info
.\mvnw.cmd flyway:migrate
Pop-Location
```

Do not run `flyway:migrate` against an existing development, protected test, or production database. The test database name `stadium_ticketing_test` is intentionally rejected by `restore.ps1`.

## Inspect tables and demo data

Set `DB_USERNAME` to the local role that owns the database, then run these PowerShell examples:

```powershell
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "\dt"
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "SELECT version, success FROM flyway_schema_history ORDER BY installed_rank;"
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "SELECT count(*) AS seats FROM seats;"
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "SELECT count(*) AS inventory_rows FROM match_seat_inventory;"
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "SELECT match_id, match_title, match_status FROM matches;"
```

Replace the example database name and port if you selected different values. `psql` prompts for a password when needed; do not put passwords in command arguments. The expected fresh demo has 35 application tables, 10,000 seats, one synthetic match, four prices, and 10,000 match-inventory rows. It has no customer or staff accounts, payments, or tickets.

## Local backup

Set `DB_USERNAME` and, when needed, `DB_PASSWORD` (or `PGUSER`/`PGPASSWORD`) in the current process. Then run:

```powershell
.\database\backup.ps1 -DatabaseName stadium_ticketing_dev
```

`backup.ps1` uses `pg_dump --schema-only` and writes a private custom-format schema dump under `database/backups/`. It deliberately exports no table rows, so it is not a full data backup and cannot contain customer or payment records. Backup paths and dump extensions are ignored by Git. Recreate a working demo database from the migration chain and `seed.sql` instead.

For legitimate production recovery, use an access-controlled organization backup process with explicit data-retention and privacy authorization; do not commit those backups here. A schema-only dump is not a substitute for production disaster recovery.

## Troubleshooting

- **PostgreSQL tools are not recognized:** install the PostgreSQL 17 command-line tools and add their `bin` directory to `PATH`, then open a new PowerShell window.
- **Connection refused:** verify the local PostgreSQL service is running and pass its port using `-PgPort` if it is not `5432`.
- **Authentication or permission denied:** verify the local role/password; grant the restore role `CREATEDB` and ensure it can own and migrate the new database. Do not put credentials in `DATABASE_URL`.
- **Wrong PostgreSQL version:** the script checks the connected server, not just the client binary. Connect to the intended local PostgreSQL 17 service.
- **Database already exists:** the script is intentionally non-destructive. Choose another unused database name; do not drop or overwrite the existing database.
- **Maven/Flyway cannot connect:** confirm `DATABASE_URL`, `DB_USERNAME`, and `DB_PASSWORD` are set in the process running the wrapper and target only the new local database.
- **Migration or seed failed:** retain the new database for inspection and read the first error. The script does not clean up failed databases. Use a different new name for a clean retry; do not modify an applied migration or run destructive SQL.
- **The app cannot connect after restore:** ensure its `DATABASE_URL` uses the same host, port, and database name, and its database credentials are authorized.

## Clean-install verification

The restore process was run against a newly initialized, isolated PostgreSQL 17.11 cluster and a new demonstration database. The existing PostgreSQL service and all pre-existing development, test, and production databases were left untouched. `restore.ps1` completed, all 17 Flyway migrations (V1–V16 plus V5_1) applied, and the final schema contained the expected 35 application tables.

The restored database contained the 10,000-seat stadium layout and 10,000 available inventory rows for the synthetic fixture. The safe seed loaded one match and four ticket-class prices. No customer accounts, password hashes, payments, tickets, or callback records were created.

The backend started against only that isolated database; `/actuator/health` returned `UP` and the public matches endpoint returned the seeded fixture. The frontend production build succeeded with `VITE_API_BASE_URL` pointed at that backend. A browser check loaded the fixture, its four prices, and all 10,000 available seats through the frontend. The build emitted Vite's existing warning about a JavaScript chunk larger than 500 kB.

The frontend Vitest suite also passed 68 tests across 21 files. This verification does not exercise authenticated customer journeys, email delivery, payment flows, or the backend database-backed test suite. Backend tests are pinned to `stadium_ticketing_test`; that protected database was not accessed. No M-Pesa credentials were configured and no payment requests were made. The backend README documents the application environment variables; Spring Boot does not load `.env` files automatically, so developers must set connection details and required keys in their process or deployment environment.

The migrations were reviewed in order against the mapped JPA entities. V3/V9 establish the seat layout; later migrations add account, reservation, payment, refund, wallet, callback, and lifecycle constraints. `restore.ps1` uses the resolved Flyway 11.14.1 PostgreSQL plugin and PostgreSQL JDBC driver versions from the Maven dependency-management BOM.
