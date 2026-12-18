# Stadium Ticketing System

A full-stack ticketing application for a single stadium. Customers can discover published matches, select a real seat, reserve it, and—after confirmed payment—access a digital ticket. Staff tools support match operations, finance, customer support, reporting, and gate entry.

**GitHub:** [Jonahkivindu/Stadiumticketingsystem](https://github.com/Jonahkivindu/Stadiumticketingsystem)

## Project objectives

- Provide a single source of truth for stadium seats, ticket inventory, reservations, payments, and issued tickets.
- Protect customer and staff operations with authentication, role-based authorization, and database constraints.
- Support a safe local installation using Flyway migrations and synthetic demonstration data.
- Keep external payment and email integrations configurable; never treat an unverified provider callback as proof of payment.

## Main features

- Customer registration, sign-in, profile, and password recovery.
- Published match discovery, ticket-class pricing, stadium seat maps, and live availability.
- Ten-minute seat reservations and checkout using eligible ticket-wallet credits, loyalty points, and M-Pesa.
- Tickets and downloadable PDFs after payment confirmation; QR validation and scan history for gate staff.
- Match, price, discount, stadium-layout, and staff administration with role-specific access.
- Payment reconciliation, refund review, customer support, loyalty, ticket wallet/rollover, audit logs, and reports.

The demo seed creates one synthetic fixture and pricing, plus the 10,000-seat inventory. It creates **no customer or staff accounts, passwords, payments, or tickets**. M-Pesa and email workflows require separately configured services. See the [demonstration guide](docs/DEMONSTRATION_GUIDE.md) for what can safely be shown without those integrations.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React 19, JavaScript, Vite 7, React Router, Axios |
| Backend | Java 21, Spring Boot 4, Spring MVC, Spring Security, Spring Data JPA |
| Database | PostgreSQL 17, Flyway migrations |
| Additional backend features | JWT authentication, ZXing QR support, OpenPDF ticket PDFs, Spring Mail, Actuator |
| Tests | JUnit/Spring integration tests; Vitest and Testing Library |

## Architecture

```text
Browser
  React/Vite SPA
       │ JSON over HTTP (/api/v1), bearer tokens for protected routes
       ▼
  Spring Boot REST API ─────── Daraja/M-Pesa (optional, configured externally)
       │                      SMTP mail (optional, password recovery)
       ▼
  PostgreSQL 17
  Flyway owns schema creation and upgrades
```

The frontend does not connect directly to PostgreSQL. The backend owns authorization, business rules, seat holds, payment state, ticket issuance, and persistence. The production profile adds stricter deployment configuration; do not enable it for local development without supplying its required settings.

## Database design overview

The canonical schema is the 17-script Flyway chain in `stadium-ticketing-backend/src/main/resources/db/migration` (V1–V16 plus V5_1). The final public schema has 35 application tables. It models:

- Stadiums, stands, sections, rows, seats, ticket classes, and match-specific seat inventory.
- Matches, prices, reservations, customer entitlements, payments, and tickets.
- Accounts, refresh-token revocation, audit records, discounts, loyalty, refunds, callbacks, ticket wallet, and rollovers.

Foreign keys, unique/check constraints, and indexes enforce the relationships and invariants. There is deliberately no checked-in `schema.sql`: apply Flyway migrations to a fresh database instead. The synthetic seed is in `database/seed.sql`. See [database setup and schema details](database/README.md).

## Requirements

- Windows PowerShell 5.1 or later for the supplied `.ps1` database scripts.
- Java 21. The checked-in Maven wrapper is used; a separate Maven install is not required.
- PostgreSQL 17 with `psql`, `createdb`, and `pg_dump` available on `PATH`.
- Node.js `^20.19.0` or `>=22.12.0` and npm (Vite 7 requirement).
- Git to clone the repository.

Install Java 21 from [Eclipse Temurin](https://adoptium.net/temurin/releases/?version=21) or another trusted JDK distributor, and install a supported Node.js version from [nodejs.org](https://nodejs.org/en/download). For PostgreSQL on Windows, use the [official PostgreSQL downloads](https://www.postgresql.org/download/windows/), install version 17, and ensure its `bin` directory is on `PATH`. Verify with `java -version`, `node --version`, `npm --version`, `psql --version`, and `createdb --version`.

## Fresh installation (Windows PowerShell)

### 1. Clone the project

```powershell
git clone https://github.com/Jonahkivindu/Stadiumticketingsystem.git
Set-Location .\Stadiumticketingsystem
```

### 2. Restore a new local demo database

Start a local PostgreSQL 17 service. From the repository root:

```powershell
.\database\restore.ps1 -DatabaseName stadium_ticketing_dev
```

The script prompts for a local PostgreSQL role/password if they are not set in the process environment. The role needs `CREATEDB`; it becomes the new database owner. The script refuses to overwrite an existing database and protects `stadium_ticketing_test`. If the default name already exists, choose another **new** name. It applies Flyway migrations and then the synthetic seed; it does not start the backend or call M-Pesa.

### 3. Configure and start the backend

Open a PowerShell window at the repository root. Replace the database placeholders with the local role/password used for restoration; do not commit populated values. Generate separate, process-only JWT and QR keys (the following creates fresh 32-byte keys without writing them to a file):

```powershell
$env:DATABASE_URL = 'jdbc:postgresql://localhost:5432/stadium_ticketing_dev'
$env:DB_USERNAME = '<your-local-postgres-role>'
$env:DB_PASSWORD = '<your-local-postgres-password>'
$env:CORS_ALLOWED_ORIGINS = 'http://127.0.0.1:5173'
$env:FRONTEND_URL = 'http://127.0.0.1:5173'

$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $jwtBytes = New-Object byte[] 32
    $rng.GetBytes($jwtBytes)
    Set-Item Env:JWT_SECRET ([Convert]::ToBase64String($jwtBytes))

    $qrBytes = New-Object byte[] 32
    $rng.GetBytes($qrBytes)
    Set-Item Env:QR_ENCRYPTION_KEY ([Convert]::ToBase64String($qrBytes))
}
finally {
    $rng.Dispose()
}

Set-Location .\stadium-ticketing-backend
.\mvnw.cmd spring-boot:run
```

The `<...>` database strings are placeholders, not usable credentials. Replace them only in your local process environment. Keep the two generated keys distinct. Spring Boot does **not** load `.env` files automatically.

Check backend health at <http://localhost:8080/actuator/health>. The API base URL is `http://localhost:8080/api/v1`.

### 4. Install and start the frontend

In a second PowerShell window at the repository root:

```powershell
Set-Location .\stadium-ticketing-frontend
npm ci
$env:VITE_API_BASE_URL = 'http://localhost:8080/api/v1'
npm run dev
```

Open the Vite URL printed in the terminal (the current Vite configuration binds to `127.0.0.1`, normally port `5173`). The backend CORS allow-list must include the exact browser origin, for example `http://127.0.0.1:5173`; `FRONTEND_URL` controls password-reset links separately. `VITE_API_BASE_URL` is read at build time.

For a different database name, use that same name in `DATABASE_URL`. For a non-default PostgreSQL port, pass `-PgPort` to the restore script and use the matching port in `DATABASE_URL`.

## Security and local files

Never commit populated `.env` files, database credentials, JWT/QR keys, M-Pesa credentials, callback tokens, or private database dumps. The repository ignore rules exclude local environment files and database backup outputs; do not bypass them with forced adds. Keep secrets in process/deployment configuration and generate separate local JWT and QR keys. Do not put secrets in `VITE_*` variables because frontend values are delivered to the browser.

## Tests and production build

Frontend, from `stadium-ticketing-frontend`:

```powershell
npm ci
npm run test
npm run build
```

Backend, from `stadium-ticketing-backend`:

```powershell
.\mvnw.cmd test
```

The backend integration tests use a fixed local database named `stadium_ticketing_test` and reject other database names. Run them only against a **disposable, dedicated test database/instance**, never a development, demo, or production database containing data you need to preserve. Do not change or bypass the test database guard. The restore script refuses this protected name.

## Documentation

- [Database installation, migrations, backup, and inspection](database/README.md)
- [Backend configuration, API, M-Pesa, email, and tests](stadium-ticketing-backend/README.md)
- [Frontend setup and API connection](stadium-ticketing-frontend/README.md)
- [Step-by-step demonstration guide](docs/DEMONSTRATION_GUIDE.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Backend API endpoint inventory](stadium-ticketing-backend/docs/API_ENDPOINT_INVENTORY.md)
- [Frontend API integration guide](stadium-ticketing-backend/docs/FRONTEND_API_INTEGRATION_GUIDE.md)

## Portability verification

The project has passed a clean-install check using a fresh, isolated PostgreSQL 17.11 cluster: all 17 migrations applied, the 35 application tables and 10,000-seat inventory were verified, the backend health endpoint returned `UP`, and the frontend displayed the synthetic match and four ticket classes. The frontend production build passed and its suite reported 68 passing tests. The clean-install portability verification did not run the protected backend test suite, which is pinned to `stadium_ticketing_test`. In a separate earlier backend test run (owner-reported; raw test output was not retained), 106 tests passed with zero failures and zero errors. A later, separate test attempt encountered 46 database application-context errors because the required test database credentials/configuration were unavailable; that attempt was not successful. These results are from different validation runs and must not be combined. They do not establish that the current backend is fully regression-verified. The portability check did **not** exercise authenticated purchases, email delivery, or external payment flows; no M-Pesa credentials or payment requests were used. See the database README for the full verification scope and limitations.
