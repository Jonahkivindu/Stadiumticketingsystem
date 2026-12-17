# PostgreSQL database setup

## Source of truth and safety

The backend schema is defined by the Flyway SQL migrations at `stadium-ticketing-backend/src/main/resources/db/migration`. The current chain is 17 scripts in Flyway order: V1–V16 plus V5_1 (version 5.1). Flyway is enabled by Spring Boot, and Hibernate schema generation is disabled.

There is deliberately no checked-in `schema.sql`. A hand-maintained or concatenated snapshot would duplicate the migrations and could be applied without the matching Flyway history. Use the migrations to create a fresh database. Flyway initializes its own history table and validates migration checksums.

The restore script only connects to a local host and refuses to use an existing database; it never drops or overwrites one. The historical Flyway chain includes `DROP` statements in V10 to remove obsolete team tables/columns, but the restore script applies that chain only after creating a new empty database. `backup.ps1` exports no table rows, and `seed.sql` inserts only synthetic records. No database credentials are stored in these files. Do not use the setup with production systems.

## PostgreSQL and database names

- PostgreSQL 17 is the documented and enforced local version.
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

Install PostgreSQL 17 and its command-line tools (`psql`, `createdb`) and Java 21. From a PowerShell session at the repository root, run:

```powershell
.\database\restore.ps1
```

The script:

1. Connects only to `localhost` (or `127.0.0.1`) and confirms the server is PostgreSQL 17.
2. Prompts for a PostgreSQL role/password if they are not already available in process environment variables. Passwords are passed through environment variables, never command-line arguments or files.
3. Refuses if the target database already exists; it does not drop, clear, or overwrite any database.
4. Creates the new database from `template0`, runs `flyway:migrate` against the Flyway migration directory without starting the web application, then applies `seed.sql`.

The default target is `stadium_ticketing_dev`. To choose another new local database:

```powershell
.\database\restore.ps1 -DatabaseName stadium_ticketing_demo
```

After setup, configure the backend process with `DATABASE_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, and `QR_ENCRYPTION_KEY`. Spring Boot does not load `.env` files automatically. The application-specific environment variable list and secret-generation guidance are in the backend README; no secret values belong in this repository. This setup script does not start the application or make M-Pesa requests.

`seed.sql` adds one published, synthetic upcoming fixture, four example KES prices, and available inventory for its 10,000 seats. It contains no customer accounts, password hashes, personal information, payment records, tickets, callbacks, or credentials. It can be rerun without resetting existing seat state.

## Local backup

Run:

```powershell
.\database\backup.ps1
```

`backup.ps1` uses `pg_dump --schema-only` and writes a private custom-format schema dump under `database/backups/`. It deliberately exports no table rows, so it is not a full data backup and cannot contain customer or payment records. Backup paths and dump extensions are ignored by Git. Recreate a working demo database from the migration chain and `seed.sql` instead.

For legitimate production recovery, use an access-controlled organization backup process with explicit data-retention and privacy authorization; do not commit those backups here. A schema-only dump is not a substitute for production disaster recovery.

## Validation and current limits

The migrations were reviewed in order against the mapped JPA entities. V3/V9 establish the seat layout; later migrations add account, reservation, payment, refund, wallet, callback, and lifecycle constraints. `restore.ps1` uses the resolved Flyway 11.14.1 PostgreSQL plugin and PostgreSQL JDBC driver versions from the Maven dependency-management BOM.

No database was connected to or modified while preparing these files. The current environment has no `psql`, `createdb`, `pg_dump`, or Docker executable, so PostgreSQL execution, actual restore, migration application, and runtime FK/constraint verification still require a local PostgreSQL 17 installation. The setup scripts intentionally fail rather than fall back to another database or a remote host.
