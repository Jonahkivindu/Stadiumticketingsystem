# Stadium Ticketing System Architecture

## Overview

The Stadium Ticketing System is a single-stadium web application. A React single-page application communicates with a Spring Boot REST API; the API owns authorization, business rules, and persistence. PostgreSQL stores the application data, and Flyway applies the versioned schema migrations. The browser does not connect directly to PostgreSQL.

## System diagram

```mermaid
flowchart LR
    subgraph Client["Client"]
        browser["Customer, staff, or gate browser"]
        spa["React 19 single-page application<br/>Vite 7, React Router, Axios"]
        browser --> spa
    end

    subgraph Backend["Spring Boot backend"]
        api["Spring Boot REST API<br/>/api/v1"]
        security["JWT authentication filter<br/>Spring Security and role authorization"]
        services["Application services<br/>matches, reservations, payments,<br/>tickets, refunds, and gate scans"]
        data["Spring Data JPA and JDBC"]
        api --> security --> services --> data
    end

    subgraph Database["Database"]
        postgres[("PostgreSQL 17")]
        flyway["Flyway migration chain<br/>V1-V16 plus V5_1"]
        flyway -->|"versioned schema changes"| postgres
    end

    daraja["Safaricom Daraja / M-Pesa<br/>optional external integration"]
    smtp["SMTP email service<br/>optional external integration"]

    spa -->|"JSON over HTTP; bearer token for protected routes"| api
    data -->|"SQL"| postgres
    services -->|"STK push and status queries"| daraja
    daraja -->|"token-protected payment and reversal callbacks"| api
    services -->|"password-reset email"| smtp
```

## Components and responsibilities

### React/Vite frontend

The React 19 frontend is built and served by Vite during local development. React Router provides customer, administration, and gate screens. Axios calls the backend API using `VITE_API_BASE_URL`, which defaults to `http://localhost:8080/api/v1`. The frontend never accesses PostgreSQL directly. Authentication tokens are held in memory by the frontend auth context; a browser reload requires signing in again.

### Spring Boot REST API

The Java 21 Spring Boot 4 backend exposes JSON endpoints under `/api/v1`. Controllers delegate business operations to services and repositories. Spring Data JPA and JDBC access PostgreSQL. The backend also owns payment-state transitions, ticket issuance, QR token handling, refund processing, and gate-scan validation.

### Authentication and role-based access

Registration and login are public endpoints. Protected API requests use bearer JWT access tokens. Spring Security is stateless and applies authorization at the request and service-method levels. Customer data is owner-scoped; staff actions require the relevant role. Roles include `CUSTOMER`, `SUPER_ADMIN`, `STADIUM_ADMIN`, `TICKETING_MANAGER`, `FINANCE_OFFICER`, `GATE_ATTENDANT`, `CUSTOMER_SUPPORT`, and `REPORTING_OFFICER`.

### PostgreSQL and Flyway

PostgreSQL 17 stores users, the stadium layout, matches, seat inventory, reservations, payments, tickets, refunds, wallet and loyalty records, audit data, and callback inboxes. Flyway owns schema creation and upgrades using the migration chain `V1`–`V16` plus `V5_1`. Flyway runs on application startup and is also used by the safe local restore procedure. Hibernate schema generation is disabled; the migrations are the schema source of truth.

## Core request flows

### Reservation and seat inventory

1. A customer views published matches, ticket-class prices, and match seat availability.
2. The authenticated customer selects a seat. The API checks the current match inventory and uses transactional locking to prevent conflicting reservations.
3. If available, the API creates a reservation and marks the inventory `HELD` for ten minutes. An expired or cancelled hold returns through the reservation lifecycle; viewing a seat alone does not reserve it.
4. The customer may continue to checkout before the hold expires.

### Payment and ticket issuance

Checkout can apply eligible ticket-wallet credit and loyalty points. An eligible remaining balance may be paid through the optional Daraja/M-Pesa integration. Payment processing is asynchronous: a callback is recorded but is not, on its own, proof of settlement. The backend reconciles the provider result; a confirmed successful payment is required before a ticket is issued. Payment simulation is not supported.

### QR tickets and gate verification

After payment confirmation, the backend issues a ticket and creates its QR token. The customer can view the ticket and download its PDF. An authenticated gate attendant or super administrator scans the QR through the gate interface. The API validates the ticket against the match and records the scan result/history in PostgreSQL. Camera use requires browser permission and a secure context (`localhost` or HTTPS).

### Email

Spring Mail sends password-reset messages through a separately configured SMTP service. Email delivery is optional for ordinary local startup, but password-reset delivery cannot be demonstrated without SMTP configuration and access to the recipient mailbox.

## Integration and demonstration limits

- M-Pesa requires authorized provider configuration and reachable callback URLs. No successful simulated-payment path is available.
- The database seed contains a synthetic published fixture and stadium inventory, but no customer or staff accounts, payments, tickets, QR codes, or wallet/loyalty balances.
- Staff screens require appropriately provisioned staff accounts. Ticket and gate-scan demonstrations require a valid issued ticket.
- The customer-facing refund-request form is not present in the frontend. The backend provides a customer refund-request API and staff refund-management routes.

See the [installation guide](../README.md), [database guide](../database/README.md), and [demonstration guide](DEMONSTRATION_GUIDE.md) for setup and workflow details.
