# Stadium Ticketing System

**A full-stack ticketing platform for match discovery, reserved stadium seating, digital tickets, and gate entry.**

[GitHub repository](https://github.com/Jonahkivindu/Stadiumticketingsystem)

The application connects a React web interface to a Spring Boot REST API and PostgreSQL. Customers can browse published matches, select a seat, make a time-limited reservation, and receive a digital ticket after payment is confirmed. Staff tools support match operations, finance, customer support, reporting, and gate scanning.

## ✨ Features

- **Match discovery** — published matches, ticket-class prices, seat maps, and availability.
- **Customer accounts** — registration, sign-in, profile management, and password recovery.
- **Seat reservations** — transactional seat holds that expire after ten minutes.
- **Checkout** — eligible ticket-wallet credits and loyalty points, with optional M-Pesa payment for an eligible balance.
- **Digital tickets** — tickets and downloadable PDFs are issued after confirmed payment; QR validation and scan history support gate entry.
- **Staff operations** — role-restricted match, pricing, discount, stadium-layout, finance, support, and reporting tools.
- **Reconciliation and auditability** — payment/refund review, callback inboxes, audit logs, wallet/loyalty records, and rollover support.

The database seed supplies one synthetic published fixture, four ticket-class prices, and a 10,000-seat inventory. It creates no customer or staff accounts, payments, tickets, QR codes, or wallet/loyalty balances.

## 🏗️ Architecture

```mermaid
flowchart LR
    user["Customer, staff, or gate attendant"]
    browser["Browser"]
    spa["React 19 SPA<br/>Vite 7, React Router"]

    subgraph backend["Spring Boot backend"]
        security["Spring Security<br/>JWT and role checks"]
        controller["REST controllers<br/>/api/v1"]
        service["Application services<br/>business rules and transactions"]
        repository["Spring Data JPA repositories<br/>and JDBC queries"]
        security --> controller --> service --> repository
    end

    postgres[("PostgreSQL 17")]
    flyway["Flyway<br/>versioned migrations"]
    daraja["Daraja / M-Pesa<br/>optional"]
    smtp["SMTP email<br/>optional"]

    user --> browser --> spa
    spa -->|"HTTP JSON request<br/>bearer token on protected requests"| security
    repository -->|"SQL SELECT, INSERT, UPDATE<br/>and transaction commits"| postgres
    postgres -->|"query results and persisted state"| repository
    controller -->|"HTTP JSON response"| spa
    flyway -->|"DDL migrations and history"| postgres
    service -->|"STK push and status queries"| daraja
    daraja -->|"token-protected callbacks"| controller
    service -->|"password-reset email"| smtp
```

The browser never connects directly to PostgreSQL. It sends HTTP requests to the React app's configured API base URL; Axios forwards JSON requests to the Spring Boot API. Spring Security checks JWT authentication and roles before protected operations reach controllers and services. Repositories use JPA or JDBC to query and update PostgreSQL, then the API returns JSON for the frontend to render. Flyway applies schema changes and records migration history; Hibernate schema generation is disabled. The local API is `http://localhost:8080/api/v1`, the Vite development server is normally `http://127.0.0.1:5173`, and PostgreSQL normally listens on port `5432`. See the [architecture guide](docs/ARCHITECTURE.md) for component responsibilities and full business flows.

### Example: match discovery and seat reservation

1. The frontend requests `GET /api/v1/matches`; the backend queries published matches and returns JSON for the match list.
2. The customer opens a match. The frontend requests its prices and seat availability; the backend reads the match-specific data from PostgreSQL.
3. After the customer selects a seat, the frontend sends `POST /api/v1/reservations` with the customer bearer token.
4. The backend authorizes the customer, checks match and seat availability, and starts a transaction. It locks the physical seat and its match inventory, claims the customer entitlement, then writes a reservation and changes inventory to `HELD` with a ten-minute expiry.
5. PostgreSQL commits the transaction. The API returns the reservation and expiry details; the frontend shows the reservation review and checkout option.

For checkout, the backend applies eligible wallet and loyalty amounts and may initiate an M-Pesa request for an eligible remainder. Payment callbacks are recorded but do not by themselves prove settlement; provider reconciliation must confirm success before the backend issues a ticket and QR token. A gate scan sends the ticket's QR token back to the API for validation and scan-history persistence.

## 🧰 Technology stack

| Area | Technologies |
|---|---|
| Frontend | React 19, JavaScript, Vite 7, React Router, Axios |
| Backend | Java 21, Spring Boot 4.0.10, Spring MVC, Spring Security, Spring Data JPA |
| Database | PostgreSQL 17, Flyway |
| Supporting libraries | JWT, ZXing QR, OpenPDF, Spring Mail, Spring Actuator |
| Frontend tests | Vitest, Testing Library |
| Backend tests | JUnit and Spring test tooling |

## 📁 Project structure

```text
stadium-ticketing-system/
├── database/
│   ├── restore.ps1           # Safe local PostgreSQL setup
│   ├── backup.ps1            # Local schema-only backup
│   ├── seed.sql              # Synthetic demonstration fixture
│   └── README.md             # Database setup and verification notes
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DEMONSTRATION_GUIDE.md
│   ├── SUBMISSION_EVIDENCE.md
│   └── TROUBLESHOOTING.md
├── stadium-ticketing-backend/
│   ├── src/main/java/com/stadium_ticketing/
│   │   ├── controller/       # REST endpoints
│   │   ├── service/          # Application and business logic
│   │   ├── repository/       # Persistence access
│   │   └── config/           # Security and application configuration
│   ├── src/main/resources/db/migration/
│   ├── src/test/java/
│   ├── pom.xml
│   └── mvnw.cmd
└── stadium-ticketing-frontend/
    ├── src/
    │   ├── components/
    │   ├── context/
    │   ├── layouts/
    │   ├── pages/
    │   ├── routes/
    │   └── services/
    ├── package.json
    └── vite.config.js
```

## 🚀 Quick start (Windows)

### Prerequisites

- Windows PowerShell 5.1 or later for the database scripts.
- Java 21 JDK. The checked-in Maven wrapper is used; a separate Maven installation is optional.
- PostgreSQL 17 with `psql`, `createdb`, and `pg_dump` available on `PATH`.
- Node.js `^20.19.0` or `>=22.12.0` and npm.
- Git.

### 1. Clone the repository

```powershell
git clone https://github.com/Jonahkivindu/Stadiumticketingsystem.git
Set-Location .\Stadiumticketingsystem
```

### 2. Create a fresh local demonstration database

Start your local PostgreSQL 17 service, then run this from the repository root:

```powershell
.\database\restore.ps1 -DatabaseName stadium_ticketing_dev
```

The script refuses to overwrite an existing database, connects only to a local PostgreSQL server, applies Flyway migrations, and loads synthetic seed data. It protects the test database name and does not start the web application or call M-Pesa. If the example database already exists, choose another unused name; do not drop or overwrite an existing database. See the [database guide](database/README.md) for details.

### 3. Configure and start the backend (Terminal 1)

Open the first PowerShell terminal at the repository root after restoring the database. Set the database connection, CORS origin, and frontend reset-link origin in this terminal. Spring Boot does not load `.env` files automatically; these settings are process environment variables.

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

The database entries in angle brackets are placeholders. Generate distinct local JWT and QR keys; the commands above create process-only keys without saving them to a file. The application validates/applies Flyway migrations at startup. Check health at <http://localhost:8080/actuator/health>.

Leave the backend terminal open while using the application. If startup reports a database connection error, confirm `DATABASE_URL`, `DB_USERNAME`, and `DB_PASSWORD` point to the same local database and role used by the restore step.

### 4. Install and start the frontend (Terminal 2)

Open a second PowerShell terminal at the repository root. The frontend uses the backend base URL including `/api/v1`:

```powershell
Set-Location .\stadium-ticketing-frontend
npm ci
$env:VITE_API_BASE_URL = 'http://localhost:8080/api/v1'
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://127.0.0.1:5173`). The backend `CORS_ALLOWED_ORIGINS` value must include that exact origin. `VITE_API_BASE_URL` is embedded at build time; never put credentials or other secrets in a `VITE_*` variable. Keep both terminals running during local use.

## 🔐 Environment configuration

The core local backend settings are:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | JDBC URL for the local PostgreSQL database, without credentials |
| `DB_USERNAME`, `DB_PASSWORD` | Local database role credentials |
| `JWT_SECRET` | Base64-encoded JWT signing key |
| `QR_ENCRYPTION_KEY` | Separate Base64-encoded QR encryption key |
| `CORS_ALLOWED_ORIGINS` | Comma-separated trusted browser origins |
| `FRONTEND_URL` | Frontend origin used in password-reset links |

Optional integrations and administrative bootstrap settings are documented in the [backend configuration guide](stadium-ticketing-backend/README.md). M-Pesa requires authorized provider configuration and reachable callback URLs; payment simulation is not supported. Password-reset email requires SMTP configuration. Never commit populated environment files, database credentials, signing keys, callback tokens, provider credentials, or private database dumps.

## 🔌 API

The local API base URL is `http://localhost:8080/api/v1`. Representative routes include:

| Operation | Endpoint |
|---|---|
| Register / sign in | `POST /api/v1/auth/register`, `POST /api/v1/auth/login` |
| List published matches | `GET /api/v1/matches` |
| Read match availability | `GET /api/v1/matches/{matchId}/ticket-availability` |
| Read a match seat map | `GET /api/v1/matches/{matchId}/seat-map` |
| Create a reservation | `POST /api/v1/reservations` |
| Checkout a reservation | `POST /api/v1/reservations/{id}/checkout` |
| List the signed-in customer's tickets | `GET /api/v1/customers/me/tickets` |
| Validate a gate scan | `POST /api/v1/gate/scans/validate` |

Protected routes require bearer authentication and, for staff actions, the appropriate role. See the [API endpoint inventory](stadium-ticketing-backend/docs/API_ENDPOINT_INVENTORY.md) for request and access details.

## 🧪 Tests and validation

Run frontend checks from `stadium-ticketing-frontend`:

```powershell
npm run test
npm run build
```

Backend tests are run from `stadium-ticketing-backend`:

```powershell
.\mvnw.cmd test
```

Backend integration tests are pinned to `stadium_ticketing_test` and reject other database names. Run them only against a disposable, dedicated test database; never bypass the guard or point tests at data you need to preserve.

The documented frontend result is **68 tests across 21 files passed**; its raw run output was not retained in the repository. An earlier backend pass of **106 tests with zero failures and zero errors** is owner-reported; raw test output was not retained. A later, separate backend attempt had **46 database application-context errors** because required test database credentials/configuration were unavailable; that attempt was not successful. The tracked runtime report also lists a separate 79-test pre-audit pass. Do not combine these runs or interpret them as proof that the current backend is fully regression-verified. See the [submission evidence checklist](docs/SUBMISSION_EVIDENCE.md) for the evidence gaps and distinctions.

The project documentation records a clean-install verification using PostgreSQL 17.11, with 17 migrations, 35 application tables, and 10,000 seats/inventory rows. The verification used an isolated demonstration database; it did not exercise authenticated purchases, email delivery, or external payment flows. The original clean-install transcript was not retained in the repository.

## 📚 Documentation

- [Architecture and data flows](docs/ARCHITECTURE.md)
- [Database restore, migrations, backup, and inspection](database/README.md)
- [Backend setup, roles, API, M-Pesa, email, and tests](stadium-ticketing-backend/README.md)
- [Frontend setup, API connection, and tests](stadium-ticketing-frontend/README.md)
- [Step-by-step demonstration guide](docs/DEMONSTRATION_GUIDE.md)
- [Submission evidence checklist](docs/SUBMISSION_EVIDENCE.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

## 🎟️ Demonstration notes

The seed contains no customer or staff accounts, purchased tickets, QR codes, payments, or wallet/loyalty balances. Register a local synthetic customer for authenticated customer screens. Staff screens require appropriately provisioned roles. A ticket and gate scan require a confirmed payment and valid ticket; M-Pesa demonstrations require authorized sandbox configuration. Customer refund requests are supported by the backend API, but the frontend does not currently provide a customer refund-request form.

Follow the [demonstration guide](docs/DEMONSTRATION_GUIDE.md), and do not use live payment credentials or real customer information in a presentation.
