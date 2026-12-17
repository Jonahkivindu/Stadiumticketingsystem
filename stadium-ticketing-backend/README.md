# Stadium Ticketing Backend

Standalone Spring Boot REST API for one stadium. The current database model has stadium ID 1, 8 stands, 32 sections, 640 rows and 10,000 seats, with VVIP, VIP, Premium and Regular ticket classes. The final schema has no team entities or multi-stadium workflow.

## What the backend does

- Publishes matches and class prices, manages sales windows and seat availability.
- Holds one seat per customer and match for 10 minutes, then releases expired holds.
- Prevents duplicate seat reservations, bookings and tickets through transactional checks and database constraints.
- Checks out in wallet-credit, loyalty-points, then M-Pesa order. M-Pesa acceptance is not payment success; a validated callback or reconciliation result is required.
- Keeps uncertain provider outcomes pending for reconciliation and never automatically repeats an uncertain STK Push.
- Issues opaque QR tickets only after payment confirmation and records gate scans.
- Supports customer refund requests, finance approval/rejection, M-Pesa reversal callbacks and manual review of uncertain outcomes.
- Maintains a separate ticket wallet ledger and eligible rollover credit lots. Rollover credits remain limited to their destination match and ticket class.
- Exposes operational, sales, finance, attendance, refund and wallet reports.

Detailed request/response examples and the frontend-facing API contract are in [docs/FRONTEND_API_INTEGRATION_GUIDE.md](docs/FRONTEND_API_INTEGRATION_GUIDE.md). The [API endpoint inventory](docs/API_ENDPOINT_INVENTORY.md) maps controller routes and role access. The latest backend findings and validation status are in [docs/BACKEND_FINAL_AUDIT.md](docs/BACKEND_FINAL_AUDIT.md).

## Roles

| Role | Main capabilities |
|---|---|
| `CUSTOMER` | Manage own account, reservations, checkout, tickets, wallet, loyalty and refund requests |
| `SUPER_ADMIN` | Staff administration and system-wide authorized operations |
| `STADIUM_ADMIN` | Inspect stadium layout and change seat availability |
| `TICKETING_MANAGER` | Manage matches, prices, discounts and ticketing operations |
| `FINANCE_OFFICER` | Review payments/refunds, execute or reject refunds, manage wallet adjustments and finance settings |
| `GATE_ATTENDANT` | Validate tickets and view gate scans |
| `CUSTOMER_SUPPORT` | Support customer records and submit/track refund requests; cannot approve or execute refunds |
| `REPORTING_OFFICER` | Read-only access to authorized reports |

Authorization is enforced server-side. Wallet adjustments and refund approval/execution are limited to finance officers and super administrators.

## Requirements

- Java 21
- Spring Boot 4.0.10 (managed by `pom.xml`)
- Maven 3.9+ or the checked-in Maven wrapper (`mvnw.cmd`)
- PostgreSQL 17

## Configuration

Copy the values from `.env.example` into the process or deployment environment you use; Spring Boot does **not** load `.env` files automatically. Keep populated environment files out of source control. The example uses a dedicated local development database; automated tests are separately pinned to `stadium_ticketing_test`.

| Variable | Purpose |
|---|---|
| `SERVER_PORT` | Optional HTTP port override; defaults to `8080`. |
| `SPRING_PROFILES_ACTIVE` | Optional Spring profile selector; use `prod` to enable production-specific configuration and validation. |
| `DATABASE_URL`, `DB_USERNAME`, `DB_PASSWORD` | PostgreSQL connection. Production values are required through the deployment secret/configuration store. |
| `JWT_SECRET` | Base64-encoded signing key with at least 32 decoded bytes; generate with `openssl rand -base64 32`. |
| `QR_ENCRYPTION_KEY` | Dedicated Base64-encoded QR AES key; generate with `openssl rand -base64 32`. Do not reuse `JWT_SECRET`. |
| `QR_LEGACY_JWT_SECRET` | Optional previous `JWT_SECRET` retained only to decrypt existing unversioned QR ciphertext after JWT-secret rotation. Keep it until all legacy QR values are reissued or otherwise migrated. |
| `JWT_ACCESS_MINUTES`, `JWT_REFRESH_MINUTES` | Optional access/refresh token lifetimes (defaults: 30 and 10080 minutes). |
| `CORS_ALLOWED_ORIGINS` | Comma-separated browser origins. For the frontend's default Vite dev server, include `http://127.0.0.1:5173`; production must list only trusted origins. |
| `FRONTEND_URL` | Frontend origin used in password-reset links. |
| `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PHONE`, `BOOTSTRAP_ADMIN_PASSWORD` | Optional first-run bootstrap super-admin values; use a strong unique password and unset after bootstrap. |
| `MPESA_BASE_URL`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_TRANSACTION_TYPE` | Daraja endpoint and STK configuration. |
| `MPESA_CALLBACK_URL`, `MPESA_CALLBACK_TOKEN` | Public HTTPS STK callback and a random token of at least 32 characters, without `/`; the URL must end in the token path segment. |
| `MPESA_INITIATOR_NAME`, `MPESA_SECURITY_CREDENTIAL`, `MPESA_REVERSAL_RESULT_URL`, `MPESA_REVERSAL_TIMEOUT_URL` | Reversal configuration and public HTTPS callback URLs; both URLs must end in the configured token path segment. |
| `MPESA_SIMULATION_ENABLED` | Must remain `false`; payment simulation is not implemented. |
| `MPESA_CONNECT_TIMEOUT_MS`, `MPESA_RESPONSE_TIMEOUT_MS` | Optional Daraja HTTP connection and response timeout values in milliseconds; defaults are 5000 and 30000. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_AUTH`, `SMTP_STARTTLS` | Password-reset email configuration. |
| `OPENAPI_ENABLED` | Optional; OpenAPI/Swagger is disabled by default under the `prod` profile. |

Local defaults and production requirements are defined in `src/main/resources/application.properties` and `src/main/resources/application-prod.properties`. Never put real database, JWT, Daraja, SMTP or callback-token values in this file or in source control.

New encrypted QR values use the `v2.` format and `QR_ENCRYPTION_KEY`. Existing unversioned QR ciphertexts continue to decrypt using the original JWT-derived key; if `JWT_SECRET` changes, set `QR_LEGACY_JWT_SECRET` to the exact previous JWT secret until no legacy QR values remain. Payment callbacks are durably recorded but are not proof of settlement: successful payments require a conclusive authenticated Daraja STK Query. Reversal callbacks leave refunds processing until finance independently verifies the outcome.

## Database and migrations

Flyway owns schema creation and upgrades; Hibernate schema generation is disabled. Apply migrations by starting the application with the intended database configuration. Never point a migration or test run at a production or development database unintentionally.

This checkout contains 17 migration scripts: V1–V16 plus V5_1 (Flyway version 5.1). V3 creates the original 10,000-seat inventory and V9 reshapes it to the final 8-stand, 32-section, 640-row, 10,000-seat layout and verifies the totals. V10 removes the historical team dependencies; later migrations add payment, wallet, refund and callback durability constraints/features. V15 adds durable reversal-callback storage and uniqueness for provider reversal transaction IDs. V16 permits a customer to hold multiple distinct seats for the same match.

This checkout is the canonical migration chain for this backend; older V28–V33 references belong to a different lineage and do not override these files. Saved test output reporting schema version 15 predates V16 and is historical evidence only; do not infer the current state of any database from it. Never edit an already-applied migration; add a forward migration only when a schema change is necessary.

Tests use the fixed URL `jdbc:postgresql://localhost:5432/stadium_ticketing_test`; `TestDatabaseConfiguration` rejects other database names before migrations run. Set `DB_USERNAME` and `DB_PASSWORD` in the test process. Do not change the test URL or bypass its guard.

For a fresh local database, schema-only backup, sanitized demo seed and safe setup details, see [database/README.md](../database/README.md). The Flyway Maven goal uses the same migration directory and environment variables without starting the web application.

## Run locally

Set `DATABASE_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, and `QR_ENCRYPTION_KEY` in the backend process environment. Use the same database role and database name used by the fresh restore. Do not put credentials into the JDBC URL or commit populated environment files. Spring Boot does not load `.env` files automatically.

The required signing/encryption keys must be distinct Base64 values with at least 32 decoded bytes. Generate new local keys; never copy production keys into a demo environment. For local Vite development, set `CORS_ALLOWED_ORIGINS` to the exact origin, normally `http://127.0.0.1:5173`, and set `FRONTEND_URL` to the frontend origin for password-reset links.

From `stadium-ticketing-backend`:

```powershell
.\mvnw.cmd spring-boot:run
```

Flyway validates and applies migrations to the configured database during startup. The local API base URL is `http://localhost:8080/api/v1`; check `http://localhost:8080/actuator/health` for the public health endpoint.

## M-Pesa configuration

Checkout and reversal workflows require Safaricom Daraja configuration: `MPESA_BASE_URL`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, and the appropriate transaction type. STK and reversal callbacks require the configured callback token and publicly reachable HTTPS callback URLs. Reversal operations additionally require the initiator name and security credential.

`MPESA_SIMULATION_ENABLED` must remain `false`; successful simulated callbacks are not supported. Use only authorized Safaricom sandbox credentials and test phone numbers for a sandbox demonstration. Do not submit a payment or approve a reversal without explicit authorization. A callback is not proof of settlement: the backend requires a conclusive provider query and finance review for uncertain outcomes.

In the `prod` profile, startup validates Daraja settings and callback URL/token requirements. Never put credentials or callback tokens in source control or expose callback tokens in logs.

## Email configuration

Password-reset delivery requires an SMTP service. Configure `SMTP_HOST`, `SMTP_PORT` (default `587`), `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM`. SMTP authentication and STARTTLS default to enabled and are controlled by `SMTP_AUTH` and `SMTP_STARTTLS`. Set `FRONTEND_URL` to the frontend origin so emailed reset links open the correct application.

Registration and ordinary local startup do not require a working SMTP service. Password-reset delivery cannot be demonstrated until mail settings and a reachable mailbox are configured. Never place SMTP credentials in source control.

## Test

From `stadium-ticketing-backend`:

```powershell
.\mvnw.cmd test
```

The suite includes database-backed integration tests. They use the fixed URL `jdbc:postgresql://localhost:5432/stadium_ticketing_test`; `TestDatabaseConfiguration` rejects other database names before migrations run. Supply `DB_USERNAME` and `DB_PASSWORD` for a dedicated, disposable PostgreSQL 17 test database. Never point tests at a development, demo, or production database containing data to preserve. The restore script intentionally refuses the protected test database name.

Daraja is mocked in automated tests; tests do not send real or sandbox M-Pesa requests. Tests do not skip or weaken payment, security, or inventory checks.

## API overview

Base URL: `http://localhost:8080/api/v1`. Authenticated requests use `Authorization: Bearer <access-token>`.

| Area | Representative endpoints |
|---|---|
| Authentication | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password`, `/auth/logout` |
| Public discovery | `GET /matches`, `/matches/{id}`, `/matches/{id}/ticket-availability`, `/stadium`, `/discounts` |
| Seat map | `GET /matches/{id}/stands`, `/matches/{id}/seat-map`, `/matches/{id}/stands/{standId}/sections`, `/matches/{id}/sections/{sectionId}/seats` |
| Reservations and checkout | `POST /reservations`, `GET /customers/me/reservations`, `POST /reservations/{id}/cancel`, `POST /reservations/{id}/checkout`, `POST /payments/mpesa/stk-push` |
| Payments and tickets | `GET /customers/me/payments`, `GET /payments/{id}`, `GET /customers/me/tickets`, `GET /tickets/{id}/download`, `POST /gate/scans/validate` |
| Wallet and loyalty | `GET /customers/me/wallet`, `/customers/me/loyalty`, and their transaction endpoints; finance-only wallet administration and adjustment endpoints |
| Refunds | Customer request/list endpoints; support submission/tracking endpoints; finance/super-admin review, approve, reject and manual-resolution endpoints |
| Administration and reports | Role-restricted match, price, discount, stadium-layout, customer and staff endpoints; finance/reporting endpoints under `/admin/reports` |

Local Swagger UI is at `http://localhost:8080/swagger-ui/index.html`; OpenAPI JSON is at `/v3/api-docs`. Production disables these endpoints unless explicitly enabled. Health is available at `/actuator/health`.

## Payment and production notes

Configure Daraja credentials using Safaricom-issued values. For sandbox verification, use only authorized sandbox credentials and test numbers. No automatic retry sends another STK Push after an uncertain submission; pending payments are reconciled through Daraja query and finance review. Reversal timeouts remain locked for manual review rather than being blindly resubmitted.

Under `prod`, startup validates the HTTPS Safaricom host, required Daraja settings, callback token length and token-protected HTTPS callback paths. Terminate TLS at a trusted HTTPS proxy/load balancer, restrict CORS, and configure proxy access logs to redact callback URL paths because they contain the callback token. Keep production secrets in a managed secret store. Password-reset email requires the SMTP settings above.

The backend does not serve frontend pages.
