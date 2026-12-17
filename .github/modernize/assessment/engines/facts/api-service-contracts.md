# API & Service Communication Contracts

The backend exposes 96 synchronous REST controller routes under `/api/v1`; most responses are JSON, with ticket downloads as PDF. Provider callbacks and scheduled reconciliation/callback workers complete asynchronous payment workflows; there is one deployable backend and no API gateway or internal service mesh.

## Service Catalog

| Service | Port | Category | Purpose |
|---|---:|---|---|
| `stadium-ticketing-backend` | 8080 | API Layer / Business / Infrastructure | Spring Boot 4.0.10 REST API for stadium tickets, reservations, payments, refunds, customer/staff operations, reporting, and gate validation; uses Spring MVC, Security, JPA/JDBC, Actuator, and Springdoc |

No separate source-built services, message brokers, service-discovery components, or gateway services were found in this repository.

## API Endpoints Inventory

The complete 96-route method/path/request/response/status/authorization inventory is maintained in [docs/API_ENDPOINT_INVENTORY.md](../../../../../stadium-ticketing-backend/docs/API_ENDPOINT_INVENTORY.md). Representative route groups:

| Service | Method | Path | Request Type | Response Type |
|---|---|---|---|---|
| Backend | POST | `/api/v1/auth/login` | `LoginRequest` | `AuthResponse` |
| Backend | GET | `/api/v1/matches` | None | `List<Match>` |
| Backend | POST | `/api/v1/reservations` | `ReservationRequest` | `ReservationResponse` |
| Backend | POST | `/api/v1/reservations/{id}/checkout` | `ReservationCheckoutRequest` | `PaymentResponse` |
| Backend | POST | `/api/v1/payments/mpesa/callback/{token}` | Daraja callback JSON | Acceptance result map |
| Backend | POST | `/api/v1/gate/scans/validate` | `GateScanRequest` | Gate result map |
| Backend | GET | `/api/v1/admin/reports/financial` | None | Financial report map |

## Management & Observability Endpoints

| Service | Endpoint | Custom Metrics |
|---|---|---|
| Backend | `GET /actuator/health` (public) | None configured |
| Backend | `GET /actuator/info` (authenticated) | None configured |
| Backend | `GET /v3/api-docs` and `/swagger-ui/index.html` when Springdoc is enabled | Not applicable |

Actuator exposure is configured for `health,info`; metrics and Prometheus endpoints are not exposed. The production profile disables Swagger/OpenAPI by default unless `OPENAPI_ENABLED=true`.

## DTOs & Contracts

Request records under `dto/request` include auth/profile, match/reschedule, reservation/checkout/STK, price/discount, refund/review, wallet, loyalty, staff/account, seat status, and gate-scan payloads. Response records under `dto/response` include `AuthResponse`, `UserResponse`, `ReservationResponse`, `PaymentResponse`, `PaymentRefundResponse`, `RefundReviewResponse`, `PaymentManualReviewResponse`, `PriceResponse`, `DiscountResponse`, `TicketResponse`, `TicketScanResponse`, loyalty and wallet summaries/transactions/settings, and `AuditHistoryEntry`. These Java records are immutable.

`Match` and `Stadium` are returned directly as mutable JPA entities; seat/admin/report/dashboard APIs also return SQL-backed maps and arrays rather than dedicated gateway DTOs. There is no multi-service gateway aggregation layer. Springdoc OpenAPI 3 is configured with HTTP bearer JWT metadata; Jackson serializes the HTTP payloads. There are no protobuf or GraphQL schemas.

## Communication Patterns

- Client-to-backend traffic is synchronous HTTP REST. API controllers call in-process service methods; services use Spring Data JPA and JDBC with PostgreSQL.
- The backend calls Safaricom Daraja synchronously through Spring `RestClient` for STK Push, reversal, and reconciliation. Provider callbacks return later over HTTP.
- STK/refund callbacks are durably stored in database inboxes and processed/retried by scheduled workers. Payment reconciliation and reservation, wallet, and ticket rollover tasks are scheduled; no broker is configured.
- The code uses persisted pending/manual-review workflows for ambiguous provider outcomes. Reversal submissions are not blindly retried. No circuit-breaker library/policy, service discovery, client load balancer, or API gateway was identified.
- API security is stateless JWT bearer authentication with controller/service role checks. Public match/auth routes and token-protected provider callback routes are deliberate exceptions. The app expects production TLS termination at a trusted proxy; the application config does not itself enforce inbound TLS.

## Service Technology Matrix

| Service | Web | Data Access | Discovery | Gateway | Actuator | Cache | Metrics |
|---|---|---|---|---|---|---|---|
| Backend | Spring MVC | Spring Data JPA and JDBC | None | None | Health and info | None identified | No metrics endpoint exposed |

## Service Communication Sequence

<!-- mermaid-checked: every participant uses `participant Id as "Label"`, no \n in aliases/messages/notes, every alt/opt/loop closed by end, no `:` inside any alias -->
```mermaid
sequenceDiagram
    participant Client as "Frontend Client"
    participant Api as "Spring Boot REST API"
    participant Controller as "REST Controller"
    participant Service as "Application Service"
    participant Database as "PostgreSQL"
    participant Daraja as "Safaricom Daraja"

    Client->>Api: POST /api/v1/reservations with bearer JWT
    Api->>Controller: Authenticate and authorize request
    Controller->>Service: Create reservation for match and seat
    Service->>Database: Lock seat and persist 10 minute hold
    Database-->>Service: Reservation and hold saved
    Service-->>Controller: ReservationResponse
    Controller-->>Client: 201 reservation
    Client->>Api: POST /api/v1/reservations/{id}/checkout
    Api->>Controller: Authenticate customer JWT
    Controller->>Service: Prepare checkout and payment
    Service->>Database: Persist pending payment and wallet or loyalty holds
    Service->>Daraja: Submit STK Push when an M-Pesa balance remains
    alt Provider response is known
        Daraja-->>Service: Checkout identifiers and acceptance status
    else Provider outcome is uncertain
        Service->>Database: Persist pending reconciliation state
    end
    Service-->>Controller: PaymentResponse pending confirmation
    Controller-->>Client: 202 accepted
    Daraja-)Api: POST token-protected payment callback
    Api->>Controller: Validate callback token and payload
    Controller->>Service: Persist callback and process pending checkout
    Service->>Database: Record result and issue ticket only after success
    Database-->>Service: Callback state and ticket result
    Controller-->>Daraja: Accepted callback acknowledgement
```
