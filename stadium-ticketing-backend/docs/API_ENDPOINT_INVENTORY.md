# Stadium Ticketing API - Endpoint Inventory

This inventory reflects the Spring MVC controllers under `src/main/java/com/stadium_ticketing/controller` and their service-level authorization checks. It lists all 96 controller-mapped routes found in the current source.

## Conventions

- Unless noted, requests and responses use JSON (`Content-Type: application/json`, `Accept: application/json`).
- Protected routes require `Authorization: Bearer <accessToken>`.
- `200` is the default for successful endpoints that do not declare another status.
- `-` means no query parameters or request body. Path parameters are listed with the path.
- The API base path is `/api/v1`; local base URL is `http://localhost:8080/api/v1`.
- Role names are `CUSTOMER`, `SUPER_ADMIN`, `STADIUM_ADMIN`, `TICKETING_MANAGER`, `FINANCE_OFFICER`, `GATE_ATTENDANT`, `CUSTOMER_SUPPORT`, and `REPORTING_OFFICER`.
- Query-list endpoints return plain arrays; the API does not expose a common `Page<T>` envelope.

## Authentication and user management

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| POST | `/api/v1/auth/register` | - | `RegisterRequest` | `AuthResponse` | 201 | Public |
| POST | `/api/v1/auth/login` | - | `LoginRequest` | `AuthResponse` | 200 | Public |
| POST | `/api/v1/auth/refresh` | - | `RefreshRequest` | `AuthResponse` | 200 | Public |
| POST | `/api/v1/auth/forgot-password` | - | `ForgotPasswordRequest` | Empty | 202 | Public |
| POST | `/api/v1/auth/reset-password` | - | `ResetPasswordRequest` | Empty | 204 | Public |
| POST | `/api/v1/auth/change-password` | - | `ChangePasswordRequest` | Empty | 204 | Authenticated, any role |
| POST | `/api/v1/auth/logout` | Optional body `RefreshRequest`; `Authorization` header is accepted by controller but authentication is required by security | Optional `RefreshRequest` | Empty | 204 | Authenticated, any role |
| GET | `/api/v1/customers/me` | - | - | `UserResponse` | 200 | `CUSTOMER` |
| PUT | `/api/v1/customers/me` | - | `ProfileUpdateRequest` | `UserResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/customers/me/dashboard` | - | - | JSON object: dashboard counts, loyalty, upcoming tickets | 200 | `CUSTOMER` |

## Stadium layout, seats, and inventory

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| GET | `/api/v1/stadium` | - | - | `Stadium` entity | 200 | Public |
| GET | `/api/v1/matches/{matchId}/stands` | `matchId` path | - | Array of stand inventory objects | 200 | Public; requires saleable match |
| GET | `/api/v1/matches/{matchId}/seat-map` | `matchId` path | - | Array of seat map objects | 200 | Public; requires saleable match |
| GET | `/api/v1/matches/{matchId}/stands/{standId}/sections` | `matchId`, `standId` path | - | Array of section inventory objects | 200 | Public; requires saleable match |
| GET | `/api/v1/matches/{matchId}/sections/{sectionId}/seats` | `matchId`, `sectionId` path | - | Array of seats for the match and section | 200 | Public; requires saleable match |
| GET | `/api/v1/admin/stands` | - | - | Array of stand/layout objects | 200 | `STADIUM_ADMIN`, `TICKETING_MANAGER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/sections` | Optional `standId` query | - | Array of section/layout objects | 200 | `STADIUM_ADMIN`, `TICKETING_MANAGER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/seats` | Optional `sectionId` query | - | Array of seat/layout objects | 200 | `STADIUM_ADMIN`, `TICKETING_MANAGER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/ticket-classes` | - | - | Array of ticket-class objects | 200 | `STADIUM_ADMIN`, `TICKETING_MANAGER`, `SUPER_ADMIN` |
| PATCH | `/api/v1/admin/seats/{id}/status` | `id` path | `SeatStatusRequest` | `{ "seatId": 10, "status": "UNAVAILABLE" }` | 200 | `STADIUM_ADMIN`, `TICKETING_MANAGER`, `SUPER_ADMIN` |

## Matches and ticket availability

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| GET | `/api/v1/matches` | - | - | Array of published `Match` entities | 200 | Public |
| GET | `/api/v1/matches/{id}` | `id` path | - | Published `Match` entity | 200 | Public |
| GET | `/api/v1/matches/{matchId}/ticket-availability` | `matchId` path | - | `{ matchId, total, available, held, booked, unavailable }` | 200 | Public; requires saleable match |
| GET | `/api/v1/admin/matches` | - | - | Array of `Match` entities | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/matches` | - | `MatchRequest` | `Match` entity | 201 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| PUT | `/api/v1/admin/matches/{id}` | `id` path | `MatchRequest` | `Match` entity | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/matches/{id}/publish` | `id` path | - | `Match` entity | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/matches/{id}/unpublish` | `id` path | - | `Match` entity | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/matches/{id}/cancel` | `id` path | - | `Match` entity | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/matches/{id}/postpone` | `id` path | - | `Match` entity | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/matches/{id}/complete` | `id` path | - | `Match` entity | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| PUT | `/api/v1/admin/matches/{id}/reschedule` | `id` path | `MatchRescheduleRequest` | `Match` entity | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |

## Ticket classes, pricing, and discounts

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| GET | `/api/v1/matches/{matchId}/prices` | `matchId` path | - | Array of `PriceResponse` | 200 | Public |
| PUT | `/api/v1/admin/matches/{matchId}/prices` | `matchId` path | `PriceUpdateRequest` | `PriceResponse` | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| PUT | `/api/v1/admin/ticket-classes/prices` | - | `AdminPriceUpdateRequest` | `PriceResponse` | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| GET | `/api/v1/discounts` | - | - | Array of `DiscountResponse` for customer-visible offers | 200 | Public |
| GET | `/api/v1/admin/discounts` | - | - | Array of `DiscountResponse` | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/discounts` | - | `DiscountRequest` | `DiscountResponse` | 201 | `TICKETING_MANAGER`, `SUPER_ADMIN` |
| PUT | `/api/v1/admin/discounts/{id}` | `id` path | `DiscountRequest` | `DiscountResponse` | 200 | `TICKETING_MANAGER`, `SUPER_ADMIN` |

## Reservations and seat holds

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| POST | `/api/v1/reservations` | - | `ReservationRequest` | `ReservationResponse` | 201 | `CUSTOMER` |
| GET | `/api/v1/reservations/{id}` | `id` path | - | `ReservationResponse` | 200 | `CUSTOMER` (owner only) |
| GET | `/api/v1/customers/me/reservations` | - | - | Array of `ReservationResponse` | 200 | `CUSTOMER` |
| POST | `/api/v1/reservations/{id}/cancel` | `id` path | - | `ReservationResponse` | 200 | `CUSTOMER` (owner only) |
| GET | `/api/v1/admin/reservations` | - | - | Array of SQL-projection objects, capped at 1,000 | 200 | `TICKETING_MANAGER`, `CUSTOMER_SUPPORT`, `SUPER_ADMIN` |

## Payments and M-Pesa

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| POST | `/api/v1/reservations/{id}/checkout` | `id` path | `ReservationCheckoutRequest` | `PaymentResponse` | 202 | `CUSTOMER` |
| POST | `/api/v1/payments/mpesa/stk-push` | - | `StkPushRequest` | `PaymentResponse` | 202 | `CUSTOMER` |
| POST | `/api/v1/payments/mpesa/callback/{token}` | `token` path; no bearer header | Provider callback JSON (`JsonNode`) | `{ "ResultCode": "0", "ResultDesc": "Accepted" }` | 200 | Public route protected by configured callback token |
| GET | `/api/v1/payments/{id}` | `id` path | - | `PaymentResponse` | 200 | `CUSTOMER` (owner only) |
| GET | `/api/v1/payments/{id}/status` | `id` path | - | `PaymentResponse` | 200 | `CUSTOMER` (owner only) |
| GET | `/api/v1/customers/me/payments` | - | - | Array of `PaymentResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/admin/payments/unresolved` | - | - | Array of `PaymentManualReviewResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/payments/{paymentId}/reconcile` | `paymentId` path | - | `PaymentResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/payments/{paymentId}/manual-review` | `paymentId` path | `PaymentManualReviewRequest` | `PaymentManualReviewResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/payments` | - | - | Array of SQL-projection payment objects, capped at 1,000 | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |

## Refunds and reversal callbacks

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| POST | `/api/v1/payments/{paymentId}/refund-requests` | `paymentId` path | `RefundRequest` | `PaymentRefundResponse` | 201 | `CUSTOMER` |
| POST | `/api/v1/admin/customers/{customerId}/payments/{paymentId}/refund-requests` | `customerId`, `paymentId` path | `RefundRequest` | `PaymentRefundResponse` | 201 | `CUSTOMER_SUPPORT`, `SUPER_ADMIN` |
| GET | `/api/v1/customers/me/refunds` | - | - | Array of `PaymentRefundResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/admin/customers/{customerId}/refunds` | `customerId` path | - | Array of `PaymentRefundResponse` | 200 | `CUSTOMER_SUPPORT`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/refunds` | - | - | Array of `PaymentRefundResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/refunds/{refundId}/review` | `refundId` path | - | `RefundReviewResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/refunds/{refundId}/manual-resolution` | `refundId` path | `RefundManualResolutionRequest` | `RefundReviewResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/refunds/{refundId}/approve` | `refundId` path | - | `PaymentRefundResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/refunds/{refundId}/reject` | `refundId` path | `RefundRejectionRequest` | `PaymentRefundResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| POST | `/api/v1/payments/mpesa/reversal-callback/{token}` | `token` path; no bearer header | Provider reversal-result JSON (`JsonNode`) | `{ "ResultCode": "0", "ResultDesc": "Accepted" }` | 200 | Public route protected by configured callback token |
| POST | `/api/v1/payments/mpesa/reversal-timeout/{token}` | `token` path; no bearer header | Provider timeout JSON (`JsonNode`) | `{ "ResultCode": "0", "ResultDesc": "Accepted" }` | 200 | Public route protected by configured callback token |

## Loyalty points and ticket wallet

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| GET | `/api/v1/customers/me/loyalty` | - | - | `LoyaltySummaryResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/customers/me/loyalty/transactions` | - | - | Array of `LoyaltyTransactionResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/admin/loyalty/settings` | - | - | `LoyaltySettingsResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| PUT | `/api/v1/admin/loyalty/settings` | - | `LoyaltySettingsRequest` | `LoyaltySettingsResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/customers/me/wallet` | - | - | `WalletSummaryResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/customers/me/wallet/transactions` | - | - | Array of `WalletTransactionResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/customers/me/rollovers` | - | - | Array of `RolloverResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/admin/wallets/{customerId}` | `customerId` path | - | `WalletSummaryResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/wallets/{customerId}/transactions` | `customerId` path | - | Array of `WalletTransactionResponse` | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| POST | `/api/v1/admin/wallets/{customerId}/adjustments` | `customerId` path | `WalletAdjustmentRequest` | `WalletTransactionResponse` | 201 | `FINANCE_OFFICER`, `SUPER_ADMIN` |

## Bookings, tickets, QR, and gate operations

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| GET | `/api/v1/customers/me/tickets` | - | - | Array of `TicketResponse` | 200 | `CUSTOMER` |
| GET | `/api/v1/tickets/{id}` | `id` path | - | `TicketResponse` | 200 | `CUSTOMER` (owner only) |
| GET | `/api/v1/tickets/{id}/status` | `id` path | - | `TicketResponse` | 200 | `CUSTOMER` (owner only) |
| GET | `/api/v1/tickets/{id}/download` | `id` path | - | PDF bytes; `Content-Type: application/pdf`; attachment `Content-Disposition` | 200 | `CUSTOMER` (owner only) |
| POST | `/api/v1/gate/scans/validate` | - | `GateScanRequest` | Scan result object | 200 | `GATE_ATTENDANT`, `SUPER_ADMIN` |
| GET | `/api/v1/gate/scans/recent` | - | - | Array of `TicketScanResponse`, newest 100 | 200 | `GATE_ATTENDANT`, `SUPER_ADMIN` |
| GET | `/api/v1/gate/scans/{id}` | `id` path | - | `TicketScanResponse` | 200 | `GATE_ATTENDANT`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/tickets` | - | - | Array of SQL-projection ticket objects, capped at 1,000 | 200 | `TICKETING_MANAGER`, `CUSTOMER_SUPPORT`, `SUPER_ADMIN` |

There is no standalone booking controller or `/bookings` resource. A customer holds a seat through a reservation, completes payment, and receives a ticket after confirmed payment. Booking counts appear in reports, but are not exposed as a separate customer CRUD API.

## Administration, reporting, and customer support

| Method | Path | Parameters | Request body | Response | Success | Access |
|---|---|---|---|---|---:|---|
| GET | `/api/v1/admin/audit-logs` | - | - | Array of SQL-projection audit objects, capped at 1,000 | 200 | `REPORTING_OFFICER`, `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/reports` | - | - | Summary report object | 200 | `REPORTING_OFFICER`, `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/reports/financial` | - | - | Financial report object | 200 | `REPORTING_OFFICER`, `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/reports/sales` | - | - | Array of per-match sales report objects | 200 | `REPORTING_OFFICER`, `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/reports/attendance` | - | - | Array of per-match attendance report objects | 200 | `REPORTING_OFFICER`, `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/reports/refunds` | - | - | Array of refund status aggregates | 200 | `REPORTING_OFFICER`, `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/reports/wallets` | - | - | Wallet report object | 200 | `FINANCE_OFFICER`, `SUPER_ADMIN` |
| GET | `/api/v1/admin/customers` | Optional `q` query | - | Array of `UserResponse` | 200 | `CUSTOMER_SUPPORT`, `SUPER_ADMIN` |
| PATCH | `/api/v1/admin/customers/{id}/status` | `id` path | `AccountStatusRequest` | `UserResponse` | 200 | `SUPER_ADMIN` |
| GET | `/api/v1/admin/staff` | - | - | Array of `UserResponse` | 200 | `SUPER_ADMIN` |
| POST | `/api/v1/admin/staff` | - | `StaffCreationRequest` | `UserResponse` | 201 | `SUPER_ADMIN` |
| PATCH | `/api/v1/admin/staff/{id}/status` | `id` path | `StaffAccountStatusRequest` | `UserResponse` | 200 | `SUPER_ADMIN` |
| PATCH | `/api/v1/admin/staff/{id}/password` | `id` path | `StaffPasswordResetRequest` | `UserResponse` | 200 | `SUPER_ADMIN` |
| PATCH | `/api/v1/admin/staff/{id}/role` | `id` path | `StaffRoleUpdateRequest` | `UserResponse` | 200 | `SUPER_ADMIN` |
| GET | `/api/v1/admin/gate-attendants` | - | - | Array of `UserResponse` | 200 | `SUPER_ADMIN` |
| POST | `/api/v1/admin/gate-attendants` | - | `StaffAccountRequest` | `UserResponse` | 201 | `SUPER_ADMIN` |

## Management and documentation routes

These are framework-managed, not part of the 96 controller routes above:

| Method | Path | Access / availability |
|---|---|---|
| GET | `/actuator/health` | Public; health endpoint exposure enabled |
| GET | `/actuator/info` | Authentication required; exposed by Actuator configuration |
| GET | `/v3/api-docs` | Public when springdoc is enabled |
| GET | `/swagger-ui/index.html` | Public when springdoc is enabled |

In the `prod` profile, Swagger/OpenAPI is disabled unless `OPENAPI_ENABLED=true`. No custom metrics endpoint is exposed; Actuator exposure is configured for `health,info`.
