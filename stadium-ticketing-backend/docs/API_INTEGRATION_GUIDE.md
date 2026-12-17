# Stadium Ticketing Backend - Frontend API Integration Guide

This guide documents the current Spring MVC API surface as implemented by the backend controllers, DTOs, security configuration, and response services. The API has 96 controller-mapped routes; endpoints are synchronous JSON over HTTP except PDF ticket downloads, M-Pesa callbacks, and scheduled reconciliation/callback processing.

The complete route-by-route reference is [API_ENDPOINT_INVENTORY.md](./API_ENDPOINT_INVENTORY.md).

## Base URL and frontend setup

The application listens on port `8080`; controller routes are prefixed with `/api/v1`.

```js
const API_BASE = "http://localhost:8080/api/v1";
```

In deployment, replace the origin with the backend's public HTTPS origin and keep `/api/v1`; the backend does not define a separate configurable API base URL. The checkout contains no detected frontend API client/base-URL setting, so configure this value in the frontend build/runtime environment.

For JSON requests, send `Content-Type: application/json` and `Accept: application/json`. Protected calls also need:

```http
Authorization: Bearer <accessToken>
```

CORS allows configured origins and methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`, allows request headers, allows credentials, and exposes `Content-Disposition` for PDF downloads. Default development origins include `http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:5500`, and `http://127.0.0.1:5500`; deployment can override these through `CORS_ALLOWED_ORIGINS`.

```js
async function api(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body != null) headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.message || `HTTP ${response.status}`);
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return body;
}
```

The PDF route must be read as a blob, not JSON:

```js
const response = await fetch(`${API_BASE}/tickets/${ticketId}/download`, {
  headers: { Authorization: `Bearer ${accessToken}` }
});
if (!response.ok) throw new Error(`Ticket download failed: ${response.status}`);
const pdf = await response.blob();
```

## Authentication and authorization

Authentication is stateless JWT bearer authentication. `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/forgot-password`, and `/auth/reset-password` are public. `POST /auth/change-password` and `/auth/logout` require an authenticated bearer access token. Refresh uses the `refreshToken` request property and does not require the access token.

Login/register return both an access and refresh token. The access token defaults to 30 minutes and refresh token to 10,080 minutes (7 days), configurable by `JWT_ACCESS_MINUTES` and `JWT_REFRESH_MINUTES`. Use the access token in the `Authorization` header. Refresh tokens are one-time: `/auth/refresh` revokes the submitted refresh token and returns a replacement pair. Logout revokes the presented access token and, if supplied in the optional body, refresh token.

Authorization is enforced by Spring Security and method-level role checks. `SUPER_ADMIN` is allowed on many but not all operations. The exact role list is in the endpoint inventory. Important groupings:

| API caller | Typical allowed operations |
|---|---|
| Public / unauthenticated | Login/register/recovery, published match discovery, public stadium/layout/seat availability and prices, customer-visible discounts, and token-protected M-Pesa callbacks |
| `CUSTOMER` | Own profile/dashboard, reservations, checkout/payments, tickets/downloads, loyalty, wallet/rollover views, and customer refund requests |
| `STADIUM_ADMIN` | Admin stadium layout queries and seat activation/availability |
| `TICKETING_MANAGER` | Match, pricing, discount, reservation/ticket operations, and admin layout queries |
| `FINANCE_OFFICER` | Payment investigation/reconciliation, refunds, loyalty settings, wallet operations, finance reports |
| `GATE_ATTENDANT` | Gate validation and scan history |
| `CUSTOMER_SUPPORT` | Customer search, reservation/ticket lookup, customer refund submission/tracking |
| `REPORTING_OFFICER` | Reports and audit-log reads |
| `SUPER_ADMIN` | Explicitly allowed administrative operations; staff management and customer status are super-admin-only |

`GET /api/v1/matches/**`, including match seat-map, availability, and price routes, is public at the HTTP security layer. Seat-map/availability services still reject matches that are not saleable. The M-Pesa callback routes are public to allow provider delivery but validate the configured token path segment; do not call them from browser code.

## Endpoint groups and purchase flow

All implemented routes, methods, body DTOs, response types, statuses, query/path parameters, and roles are listed in [API_ENDPOINT_INVENTORY.md](./API_ENDPOINT_INVENTORY.md). No endpoint in the inventory has a `Page<T>` response or page/size query parameters. Customer discovery and administrative list endpoints generally return arrays; selected raw admin tables use a fixed `LIMIT 1000`, and recent gate scans return at most 100 records.

Typical purchase flow:

1. Discover matches with `GET /matches`, inspect one with `GET /matches/{id}`, then obtain prices/layout through public routes.
2. Authenticate as a customer. Hold one seat with `POST /reservations` and `{ "matchId": 1, "seatId": 10 }`. The service creates a 10-minute hold.
3. Start checkout with `POST /reservations/{id}/checkout`, or the direct `POST /payments/mpesa/stk-push` route. Both accept the same checkout values, with the direct STK route also requiring `reservationId`.
4. Treat the response as a pending/payment-intent state, not final proof of payment. Poll `GET /payments/{id}/status` or `GET /customers/me/payments`; confirmed provider callback/reconciliation controls payment completion and ticket issuance.
5. Read the issued ticket from `GET /customers/me/tickets`, inspect it at `/tickets/{id}`, and download its PDF at `/tickets/{id}/download`.

There is **no standalone `/bookings` API**. Reservations model the temporary hold and payment/ticket endpoints complete purchase. A booking count is included in reports, but no booking CRUD controller exists.

M-Pesa callback handlers accept provider JSON, persist callbacks, and respond with `{"ResultCode":"0","ResultDesc":"Accepted"}` when accepted. A pending/uncertain STK request is reconciled; the backend does not treat an STK acceptance response as payment success. Configure Daraja credentials and public callback URLs outside source control.

## Request DTOs, validation, and examples

All JSON request DTOs are Java records serialized with camelCase property names. `@Valid` controller arguments reject invalid fields with HTTP 422. Rules below reflect DTO annotations plus relevant service-level validation. Unless stated otherwise, fields without a validation annotation may be omitted or null; nullable fields may be omitted in examples.

| Request DTO | Fields and rules |
|---|---|
| `RegisterRequest` | `fullName` required, max 150; `email` required, valid email, max 180; `phoneNumber` required, `+` optional then 9-20 digits; `password` required, 8-72 chars |
| `LoginRequest` | `email` required and valid email; `password` required |
| `RefreshRequest` | `refreshToken` required |
| `ForgotPasswordRequest` | `email` required and valid email |
| `ResetPasswordRequest` | `token` required; `newPassword` required, 8-72 chars |
| `ChangePasswordRequest` | `currentPassword` required; `newPassword` required, 8-72 chars |
| `ProfileUpdateRequest` | `fullName` required, max 150; `email` required and valid, max 180; `phoneNumber` required, 9-20 digits with optional leading `+` |
| `ReservationRequest` | `matchId` and `seatId` required numbers |
| `ReservationCheckoutRequest` | `phoneNumber` required and Kenyan mobile format (`07...`, `01...`, `254...`, optional `+`); optional `pointsToRedeem` must be >= 0; optional `walletAmount` >= 0 with at most 10 integer and 2 fraction digits |
| `StkPushRequest` | Same phone/points/wallet rules as checkout; `reservationId` required |
| `MatchRequest` | `title` required, max 200; `kickoffAt` required ISO-8601 offset date-time; optional `description`, `salesOpenAt`, `salesCloseAt` |
| `MatchRescheduleRequest` | `kickoffAt` required and future ISO-8601 offset date-time; optional `salesOpenAt`, `salesCloseAt` |
| `PriceUpdateRequest` | `ticketClassId` required; `price` required and >= 0.01 |
| `AdminPriceUpdateRequest` | `matchId`, `ticketClassId`, `price` required; `price` >= 0.01 |
| `DiscountRequest` | `name` required, max 150; optional `description`; required `type` in `EARLY_BIRD`, `LATE_PURCHASE`, `FIXED_AMOUNT`, `PERCENTAGE`; `value` required and >= 0.01; optional `maximumDiscountAmount`, `maximumTickets`; `startsAt`, `endsAt` required date-times and start must be before end; `active`, `allowStacking` booleans; optional match/class ID sets. Percentage value cannot exceed 100; max tickets, if supplied, must be >= 1; max discount, if supplied, must be > 0 |
| `RefundRequest` | `reason` required, max 1,000 |
| `RefundRejectionRequest` | `reason` required, max 1,000 |
| `RefundManualResolutionRequest` | `resolution` required: `CONFIRMED_COMPLETED`, `CONFIRMED_FAILED`, or `UNRESOLVED`; `note` required, max 1,000; `evidenceReference` required, max 300; optional `providerTransactionId`, max 120 |
| `PaymentManualReviewRequest` | `note` required, max 2,000 |
| `LoyaltySettingsRequest` | `pointsPerKes`, `kesPerPoint`, `minimumRedemptionPoints`, `eligiblePurchaseAmount` required; decimal amounts marked `@DecimalMin("0.0")`; optional redemption maximum percentage/amount; `redemptionEnabled`, `earningEnabled` booleans. Service also validates compatible redemption configuration |
| `WalletAdjustmentRequest` | `amount` between -10,000,000.00 and 10,000,000.00; `reason` required, max 500; `reference` required, max 120. Service rejects zero adjustment |
| `AccountStatusRequest` | `status` required; service accepts `ACTIVE`, `INACTIVE`, `SUSPENDED` |
| `SeatStatusRequest` | `status` required, exactly `ACTIVE` or `UNAVAILABLE` |
| `StaffCreationRequest` | Required `fullName` max 150, valid `email` max 180, phone 9-20 digits with optional `+`, password 12-72 chars, `staffRole` one of `STADIUM_ADMIN`, `TICKETING_MANAGER`, `FINANCE_OFFICER`, `GATE_ATTENDANT`, `CUSTOMER_SUPPORT`, `REPORTING_OFFICER` |
| `StaffAccountRequest` | Required `fullName` max 150, valid `email` max 180, phone 9-20 digits with optional `+`, password 12-72 chars; used to create gate attendants |
| `StaffAccountStatusRequest` | Required `status` exactly `ACTIVE`, `INACTIVE`, or `SUSPENDED` |
| `StaffPasswordResetRequest` | Required `newPassword` of 12-72 characters; the reset replaces the staff password and invalidates existing tokens |
| `StaffRoleUpdateRequest` | Required `staffRole` exactly `STADIUM_ADMIN`, `TICKETING_MANAGER`, `FINANCE_OFFICER`, `GATE_ATTENDANT`, `CUSTOMER_SUPPORT`, or `REPORTING_OFFICER`; `SUPER_ADMIN` cannot be assigned through this endpoint |
| `GateScanRequest` | `qrToken` required; `matchId` required and > 0; optional `deviceReference` |

Examples (use the endpoint inventory to map each DTO to its route):

```json
// RegisterRequest
{
  "fullName": "Alex Customer",
  "email": "alex@example.com",
  "phoneNumber": "+254712345678",
  "password": "example-password"
}
```

```json
// LoginRequest / RefreshRequest / password reset and change
{ "email": "alex@example.com", "password": "example-password" }
{ "refreshToken": "<refresh-token>" }
{ "email": "alex@example.com" }
{ "token": "<reset-token>", "newPassword": "new-example-password" }
{ "currentPassword": "old-example-password", "newPassword": "new-example-password" }
```

```json
// ProfileUpdateRequest / ReservationRequest / checkout / STK push
{ "fullName": "Alex Customer", "email": "alex@example.com", "phoneNumber": "+254712345678" }
{ "matchId": 12, "seatId": 450 }
{ "phoneNumber": "0712345678", "pointsToRedeem": 100, "walletAmount": 500.00 }
{ "reservationId": 987, "phoneNumber": "0712345678", "pointsToRedeem": 100, "walletAmount": 500.00 }
```

```json
// MatchRequest / MatchRescheduleRequest
{
  "title": "City Derby",
  "description": "League fixture",
  "kickoffAt": "2027-03-15T18:00:00+03:00",
  "salesOpenAt": "2027-03-01T09:00:00+03:00",
  "salesCloseAt": "2027-03-15T16:00:00+03:00"
}
{ "kickoffAt": "2027-03-20T18:00:00+03:00" }
```

```json
// PriceUpdateRequest / AdminPriceUpdateRequest / DiscountRequest
{ "ticketClassId": 2, "price": 1200.00 }
{ "matchId": 12, "ticketClassId": 2, "price": 1200.00 }
{
  "name": "Early bird",
  "description": "Advance purchase offer",
  "type": "PERCENTAGE",
  "value": 10,
  "maximumDiscountAmount": 500,
  "maximumTickets": 100,
  "startsAt": "2027-03-01T00:00:00+03:00",
  "endsAt": "2027-03-10T23:59:59+03:00",
  "active": true,
  "allowStacking": false,
  "matchIds": [12],
  "ticketClassIds": [2]
}
```

```json
// RefundRequest / RefundRejectionRequest / RefundManualResolutionRequest
{ "reason": "Unable to attend" }
{ "reason": "Request is outside the refund policy" }
{
  "resolution": "CONFIRMED_COMPLETED",
  "note": "Provider portal confirms reversal",
  "evidenceReference": "CASE-2027-104",
  "providerTransactionId": "REV123456"
}
```

```json
// PaymentManualReviewRequest / LoyaltySettingsRequest / WalletAdjustmentRequest
{ "note": "Provider checkout reference unavailable; retained for manual review" }
{
  "pointsPerKes": 1,
  "kesPerPoint": 0.25,
  "minimumRedemptionPoints": 100,
  "maximumRedemptionPercentage": 25,
  "maximumRedemptionAmount": 1000,
  "eligiblePurchaseAmount": 100,
  "redemptionEnabled": true,
  "earningEnabled": true
}
{ "amount": 500, "reason": "Service recovery", "reference": "CASE-123" }
```

```json
// AccountStatusRequest / SeatStatusRequest / staff DTOs / GateScanRequest
{ "status": "SUSPENDED" }
{ "status": "UNAVAILABLE" }
{
  "fullName": "Gate Attendant",
  "email": "gate@example.com",
  "phoneNumber": "+254712345678",
  "password": "strong-example-password"
}
{
  "fullName": "Finance Officer",
  "email": "finance@example.com",
  "phoneNumber": "+254712345678",
  "password": "strong-example-password",
  "staffRole": "FINANCE_OFFICER"
}
{ "qrToken": "<opaque-qr-token>", "matchId": 12, "deviceReference": "GATE-A-01" }
```

`POST /auth/logout` accepts no body or an optional `RefreshRequest` body; the access bearer token is still required by security.

## Response contracts and examples

The typed response records are immutable Java records; JSON uses camelCase. The controller returns these response types:

| Response type | Returned by |
|---|---|
| `AuthResponse`, containing `UserResponse` | Register, login, refresh |
| `UserResponse` | Customer profile, staff/customer administration |
| `ReservationResponse` | Reservation create/read/list/cancel |
| `PaymentResponse` | Checkout, STK, payment read/status/list, reconciliation |
| `PaymentRefundResponse`, `RefundReviewResponse` | Refund operations |
| `PaymentManualReviewResponse` | Unresolved payments/manual review |
| `PriceResponse`, `DiscountResponse` | Pricing and discounts |
| `TicketResponse` | Ticket read/list/status |
| `TicketScanResponse` | Gate scan history |
| `LoyaltySummaryResponse`, `LoyaltyTransactionResponse`, `LoyaltySettingsResponse` | Loyalty routes |
| `WalletSummaryResponse`, `WalletTransactionResponse`, `RolloverResponse` | Ticket wallet and rollovers |
| `AuditHistoryEntry` | Embedded in refund/payment manual-review response history |

Representative JSON shapes (values are illustrative; field names and shape are from the response records):

```json
{
  "accessToken": "<jwt>",
  "refreshToken": "<jwt>",
  "tokenType": "Bearer",
  "expiresInSeconds": 1800,
  "user": {
    "id": 41,
    "fullName": "Alex Customer",
    "email": "alex@example.com",
    "phoneNumber": "+254712345678",
    "accountType": "CUSTOMER",
    "staffRole": null,
    "accountStatus": "ACTIVE"
  }
}
```

```json
{
  "id": 987,
  "reference": "RSV-EXAMPLE",
  "matchId": 12,
  "seatId": 450,
  "status": "HELD",
  "originalPrice": 1200.00,
  "discountName": null,
  "discountType": null,
  "discountValue": null,
  "discountAmount": 0.00,
  "finalPrice": 1200.00,
  "expiresAt": "2027-03-15T10:10:00+03:00"
}
```

```json
{
  "id": 654,
  "reference": "PAY-EXAMPLE",
  "reservationId": 987,
  "method": "MPESA",
  "status": "PENDING",
  "amount": 1200.00,
  "walletAmount": 0.00,
  "pointsUsed": 0,
  "pointsValue": 0.00,
  "mpesaAmount": 1200.00,
  "currency": "KES",
  "checkoutRequestId": "ws_CO_EXAMPLE",
  "receiptNumber": null,
  "createdAt": "2027-03-15T10:00:00+03:00"
}
```

```json
{
  "id": 321,
  "ticketNumber": "TKT-EXAMPLE",
  "matchId": 12,
  "matchTitle": "City Derby",
  "kickoffAt": "2027-03-15T18:00:00+03:00",
  "stadium": "National Stadium",
  "ticketClass": "VIP",
  "stand": "West",
  "section": "W1",
  "row": "A",
  "seatNumber": 10,
  "seatCode": "W1-A-10",
  "originalPrice": 1200.00,
  "discountName": null,
  "discountType": null,
  "discountValue": null,
  "discountAmount": 0.00,
  "finalPrice": 1200.00,
  "status": "VALID",
  "issuedAt": "2027-03-15T10:05:00+03:00",
  "scannedAt": null,
  "qrToken": "<opaque-token>"
}
```

```json
{
  "availablePoints": 250,
  "reservedPoints": 0,
  "totalEarnedPoints": 400,
  "totalRedeemedPoints": 150,
  "reversedPoints": 0,
  "estimatedValueKes": 62.50
}
```

```json
{
  "availableCredits": 500.00,
  "reservedCredits": 0.00,
  "currency": "KES"
}
```

```json
{
  "scanId": 88,
  "ticketNumber": "TKT-EXAMPLE",
  "matchId": 12,
  "result": "VALID",
  "scannedAt": "2027-03-15T17:15:00+03:00",
  "deviceReference": "GATE-A-01"
}
```

Additional actual response-record examples:

```json
// UserResponse
{
  "id": 41,
  "fullName": "Alex Customer",
  "email": "alex@example.com",
  "phoneNumber": "+254712345678",
  "accountType": "CUSTOMER",
  "staffRole": null,
  "accountStatus": "ACTIVE"
}
```

```json
// PaymentRefundResponse
{
  "id": 77,
  "paymentId": 654,
  "ticketId": 321,
  "customerId": 41,
  "status": "REQUESTED",
  "amount": 1200.00,
  "walletAmountToReturn": 0.00,
  "pointsToReturn": 0,
  "reason": "Unable to attend",
  "reviewNote": null,
  "failureReason": null,
  "providerTransactionId": null,
  "requestedAt": "2027-03-15T10:20:00+03:00",
  "reviewedAt": null,
  "completedAt": null
}
```

```json
// RefundReviewResponse
{
  "refundId": 77,
  "paymentId": 654,
  "ticketId": 321,
  "status": "PROCESSING",
  "amount": 1200.00,
  "walletAmountToReturn": 0.00,
  "pointsToReturn": 0,
  "reason": "Unable to attend",
  "reviewNote": null,
  "failureReason": null,
  "providerConversationId": "conversation-id",
  "originatorConversationId": "originator-id",
  "providerTransactionId": null,
  "callbackStatus": "PENDING",
  "requestedAt": "2027-03-15T10:20:00+03:00",
  "reviewedAt": "2027-03-15T10:25:00+03:00",
  "completedAt": null,
  "history": [
    {
      "auditId": 900,
      "action": "REFUND_APPROVED",
      "actorUserId": 9,
      "description": "Refund approved",
      "createdAt": "2027-03-15T10:25:00+03:00"
    }
  ]
}
```

```json
// PaymentManualReviewResponse
{
  "paymentId": 654,
  "reference": "PAY-EXAMPLE",
  "status": "PENDING",
  "method": "MPESA",
  "amount": 1200.00,
  "mpesaAmount": 1200.00,
  "merchantRequestId": null,
  "checkoutRequestId": null,
  "receiptNumber": null,
  "callbackReceivedAt": null,
  "lastReconciliationAttemptAt": null,
  "failureReason": "Provider outcome unknown",
  "createdAt": "2027-03-15T10:00:00+03:00",
  "history": []
}
```

```json
// PriceResponse / DiscountResponse
{
  "matchId": 12,
  "ticketClassId": 2,
  "ticketClass": "VIP",
  "price": 1200.00,
  "currency": "KES"
}
{
  "id": 4,
  "name": "Early bird",
  "description": "Advance purchase offer",
  "type": "PERCENTAGE",
  "value": 10,
  "maximumDiscountAmount": 500.00,
  "maximumTickets": 100,
  "ticketsReserved": 12,
  "ticketsSold": 0,
  "startsAt": "2027-03-01T00:00:00+03:00",
  "endsAt": "2027-03-10T23:59:59+03:00",
  "active": true,
  "allowStacking": false,
  "matchIds": [12],
  "ticketClassIds": [2]
}
```

```json
// LoyaltyTransactionResponse / LoyaltySettingsResponse
{
  "id": 101,
  "type": "EARNED",
  "points": 100,
  "description": "Ticket purchase",
  "referenceType": "PAYMENT",
  "referenceId": 654,
  "createdAt": "2027-03-15T10:05:00+03:00"
}
{
  "pointsPerKes": 1,
  "kesPerPoint": 0.25,
  "minimumRedemptionPoints": 100,
  "maximumRedemptionPercentage": 25,
  "maximumRedemptionAmount": 1000.00,
  "eligiblePurchaseAmount": 100.00,
  "redemptionEnabled": true,
  "earningEnabled": true
}
```

```json
// WalletTransactionResponse / RolloverResponse
{
  "id": 52,
  "type": "ADJUSTMENT",
  "amount": 500.00,
  "source": "ADMIN_ADJUSTMENT",
  "referenceType": "CASE",
  "referenceId": null,
  "externalReference": "CASE-123",
  "reason": "Service recovery",
  "createdAt": "2027-03-15T10:00:00+03:00"
}
{
  "id": 31,
  "sourceTicketId": 321,
  "sourceMatchId": 12,
  "sourceMatch": "City Derby",
  "destinationMatchId": null,
  "destinationMatch": null,
  "status": "PENDING",
  "originalValue": 1200.00,
  "replacementValue": null,
  "walletAdjustment": null,
  "createdAt": "2027-03-15T10:00:00+03:00"
}
```

`AuditHistoryEntry` is `{ "auditId": 900, "action": "REFUND_APPROVED", "actorUserId": 9, "description": "Refund approved", "createdAt": "2027-03-15T10:25:00+03:00" }`. Field types and order are defined in the Java records under `dto/response`.

### Direct entities and dynamic JSON maps

Some endpoints do not use response DTOs:

- Match routes return the mutable `Match` entity with `id`, nested `stadium`, `title`, `description`, `kickoffAt`, `salesOpenAt`, `salesCloseAt`, `matchStatus`, `publicationStatus`, and `createdAt`. `Stadium` is returned by `/stadium` with `id`, `name`, `alternateName`, `location`, `country`, `totalCapacity`, `active`, and `createdAt`. These are current entity serialization shapes, not dedicated versioned API DTOs.
- Seat/layout endpoints return SQL projection maps in camelCase. Key sets are defined by their select aliases: the seat map includes `standId`, `standName`, `ticketClass`, `sectionId`, `sectionName`, `row`, `seatId`, `seatNumber`, `seatCode`, `status`; stand/section/seat admin rows and inventory aggregates have the aliases listed in the endpoint/controller SQL.
- Dashboard is a map with `ticketCount`, `upcomingTicketCount`, `activeReservationCount`, `loyalty` (`availablePoints`, `reservedPoints`), and `upcomingTickets`.
- Gate validation returns `result` and `message`, plus ticket information when a ticket is resolved (ticket number/status, match, customer, class, stand, section, row, seat number).
- Admin reservations/payments/tickets/audit logs and report endpoints return maps with keys from their SQL aliases. Report fields include `customers`, `matches`, ticket/payment/revenue metrics, `seatStatus`, `salesByMatch`; financial totals; per-match sales/attendance arrays; refund aggregates; and wallet summary/credit-lot/transaction aggregates. They are not wrapped in a page object.
- `/tickets/{id}/download` returns PDF binary data, not a JSON DTO.

For these map/entity endpoints, integrate using the current key names and treat entity/map shapes as less explicit contracts than the named response records.

The current SQL-backed projection key sets are:

| Route(s) | JSON object keys |
|---|---|
| `GET /matches/{matchId}/stands` | `standId`, `standName`, `standCode`, `displayOrder`, `total`, `available`, `held`, `booked`, `unavailable` |
| `GET /matches/{matchId}/stands/{standId}/sections` | `sectionId`, `sectionName`, `ticketClass`, `standName`, `total`, `available`, `held`, `booked`, `unavailable` |
| `GET /matches/{matchId}/sections/{sectionId}/seats` | `seatId`, `seatNumber`, `seatCode`, `row`, `status` |
| `GET /admin/stands` | `standId`, `name`, `code`, `capacity`, `active`, `sectionCount` |
| `GET /admin/sections` | `sectionId`, `name`, `sectionNumber`, `zone`, `capacity`, `standId`, `standName`, `ticketClassId`, `ticketClass` |
| `GET /admin/seats` | `seatId`, `seatCode`, `seatNumber`, `status`, `rowLabel`, `sectionId`, `sectionName`, `standName` |
| `GET /admin/ticket-classes` | `ticketClassId`, `name`, `description`, `capacity`, `active` |
| `GET /admin/reservations` | `reservationId`, `reference`, `status`, `expiresAt`, `originalPrice`, `discountAmount`, `finalPrice`, `customerId`, `customerName`, `matchId`, `matchTitle`, `seatCode` |
| `GET /admin/payments` | `paymentId`, `reference`, `status`, `method`, `amount`, `walletAmount`, `pointsUsed`, `pointsValue`, `mpesaAmount`, `receiptNumber`, `checkoutRequestId`, `failureReason`, `createdAt`, `customerName`, `matchTitle` |
| `GET /admin/tickets` | `ticketId`, `ticketNumber`, `status`, `issuedAt`, `scannedAt`, `finalPrice`, `customerName`, `matchTitle`, `ticketClass`, `seatCode` |
| `GET /admin/audit-logs` | `auditId`, `action`, `entityType`, `entityId`, `description`, `ipAddress`, `createdAt`, `userName` |

Report map projections:

- `GET /admin/reports`: `customers`, `matches`, `issuedTickets`, `ticketsSold`, `validTickets`, `validStatusTicketsOnInactiveMatches`, `usedTickets`, `cancelledTickets`, `refundedTickets`, `refundPendingTickets`, `ticketsScanned`, `pendingPayments`, `failedPayments`, `grossSuccessfulPaymentsKes`, `completedRefundsKes`, `revenueKes`, `netRevenueKes`, `seatStatus`, `salesByMatch`.
- `GET /admin/reports/financial`: `successfulPaymentCount`, `grossSuccessfulPaymentsKes`, `grossMpesaCollectionsKes`, `grossWalletContributionsKes`, `grossLoyaltyContributionsKes`, `completedRefundCount`, `completedMpesaRefundsKes`, `completedWalletRefundCreditsKes`, `completedLoyaltyValueReturnsKes`, `completedRefundsKes`, `netRevenueKes`, `netMpesaCollectionsKes`, `currency`.
- `GET /admin/reports/sales`: per row `matchId`, `matchTitle`, `confirmedBookings`, `cancelledBookings`, `expiredBookings`, `issuedTickets`, `validTickets`, `validStatusTicketsOnInactiveMatches`, `usedTickets`, `cancelledTickets`, `refundPendingTickets`, `refundedTickets`, `expiredTickets`, `rolloverPendingTickets`, `rolledOverTickets`, `issuedTicketValueKes`, `grossSuccessfulPaymentsKes`, `completedRefundsKes`, `netRevenueKes`.
- `GET /admin/reports/attendance`: per row `matchId`, `matchTitle`, `usedTickets`, `validatedAttendance`, `scanCount`, `validatedScanCount`, `duplicateScanCount`, `deniedScanCount`.
- `GET /admin/reports/refunds`: per row `status`, `refundCount`, `mpesaAmountKes`, `walletCreditAmountKes`, `loyaltyPointsReturned`, `loyaltyValueReturnedKes`, `totalRefundValueKes`.
- `GET /admin/reports/wallets`: `walletAccounts`, `availableCreditsKes`, `reservedCreditsKes`, `spentCreditsKes`, `adjustedCreditsKes`, `expiredCreditsKes`, `transferredCreditsKes`, `creditLotsBySource`, `transactionsByType`, `recentTransactions`, `currency`.

Examples of dynamic response shapes:

```json
// GET /matches/{matchId}/ticket-availability
{
  "matchId": 12,
  "total": 10000,
  "available": 9700,
  "held": 10,
  "booked": 280,
  "unavailable": 10
}
```

```json
// GET /matches/{matchId}/seat-map (one array entry)
[
  {
    "standId": 1,
    "standName": "West",
    "ticketClass": "VIP",
    "sectionId": 5,
    "sectionName": "W1",
    "row": "A",
    "seatId": 450,
    "seatNumber": 10,
    "seatCode": "W1-A-10",
    "status": "AVAILABLE"
  }
]
```

```json
// GET /customers/me/dashboard
{
  "ticketCount": 2,
  "upcomingTicketCount": 1,
  "activeReservationCount": 0,
  "loyalty": { "availablePoints": 250, "reservedPoints": 0 },
  "upcomingTickets": [
    {
      "ticketId": 321,
      "ticketNumber": "TKT-EXAMPLE",
      "status": "VALID",
      "matchId": 12,
      "matchTitle": "City Derby",
      "kickoffAt": "2027-03-15T18:00:00+03:00",
      "seatCode": "W1-A-10"
    }
  ]
}
```

```json
// Match entity response (nested stadium fields are the Stadium entity shape)
{
  "id": 12,
  "stadium": {
    "id": 1,
    "name": "National Stadium",
    "alternateName": null,
    "location": "Nairobi",
    "country": "Kenya",
    "totalCapacity": 10000,
    "active": true,
    "createdAt": "2026-01-01T10:00:00+03:00"
  },
  "title": "City Derby",
  "description": "League fixture",
  "kickoffAt": "2027-03-15T18:00:00+03:00",
  "salesOpenAt": "2027-03-01T09:00:00+03:00",
  "salesCloseAt": "2027-03-15T16:00:00+03:00",
  "matchStatus": "SCHEDULED",
  "publicationStatus": "PUBLISHED",
  "createdAt": "2026-12-01T10:00:00+03:00"
}
```

```json
// GET /gate/scans/validate (successful scan result shape)
{
  "result": "VALID",
  "message": "Valid ticket: admit customer",
  "ticketNumber": "TKT-EXAMPLE",
  "ticketStatus": "USED",
  "matchId": 12,
  "match": "City Derby",
  "customerName": "Alex Customer",
  "ticketClass": "VIP",
  "stand": "West",
  "section": "W1",
  "row": "A",
  "seatNumber": 10
}
```

## Status codes and error handling

Successful status codes are shown for each route in the endpoint inventory. Creation routes explicitly return 201 (`register`, reservation/refund request, discounts, staff, gate-attendant accounts, wallet adjustment). Checkout/STK return 202. Forgot password returns 202 with an empty body. Reset password, change password, and logout return 204 with no body. Most other successful handlers return 200.

The custom `GlobalExceptionHandler` returns:

- A `ResponseStatusException`: its HTTP status and `timestamp`, `status`, `code`, `message` (`code` and `message` are the exception reason).
- Invalid `@Valid` DTO: HTTP 422 with `timestamp`, `status`, `code: "VALIDATION_ERROR"`, and `errors` mapping field names to validation messages.
- Bad login credentials: HTTP 401 with `code: "INVALID_CREDENTIALS"` and a generic message.
- `IllegalArgumentException`: HTTP 400 with `code: "INVALID_REQUEST"` and a message.

Examples:

```json
{
  "timestamp": "2027-03-01T10:00:00Z",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "errors": {
    "email": "must be a well-formed email address"
  }
}
```

```json
{
  "timestamp": "2027-03-01T10:00:00Z",
  "status": 409,
  "code": "SEAT_NOT_AVAILABLE",
  "message": "SEAT_NOT_AVAILABLE"
}
```

Service-level errors include 400, 401, 403, 404, 409, 422, 429, 502, and 503 depending on endpoint and condition. Examples include `INVALID_REFRESH_TOKEN`, `NOT_AUTHORIZED`, `MATCH_NOT_FOUND`, `SEAT_NOT_AVAILABLE`, `RESERVATION_EXPIRED`, `PAYMENT_NOT_FOUND`, `REFUND_ALREADY_REQUESTED`, `LOGIN_RATE_LIMITED`, and provider/query failures. The security filter's unauthenticated/forbidden responses are handled by Spring Security rather than the custom exception handler; do not assume they have the same JSON body.

## Pagination, filters, and headers

No controller accepts `Pageable`, `page`, `size`, `offset`, or a general limit parameter. List routes return arrays. Relevant filters only:

| Route | Query parameter |
|---|---|
| `GET /admin/sections` | Optional `standId` |
| `GET /admin/seats` | Optional `sectionId` |
| `GET /admin/customers` | Optional `q`; absent/blank lists customers |

Most list endpoints have no query filter. Some administrative SQL listings hard-cap results to 1,000 and recent scans return top 100, as noted in the inventory. Send `Authorization` only where required; JSON body endpoints should also set `Content-Type`. Callback routes intentionally have no bearer requirement; their opaque token is a required path segment. Ticket PDF response exposes `Content-Disposition` to CORS clients.

## OpenAPI / Swagger and management

The project includes Springdoc OpenAPI 3 and defines API metadata and an HTTP bearer JWT scheme. In local/default configuration, use:

- Swagger UI: `http://localhost:8080/swagger-ui/index.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`

Both routes are allowed by Spring Security when available. Under the `prod` profile they are disabled by default; set `OPENAPI_ENABLED=true` only when intentionally exposing them. Actuator exposure is configured as `health,info`; `/actuator/health` is public and `/actuator/info` requires authentication under the current security matcher rules.

## Implemented gaps and access limits

- There is no `/bookings` resource/controller; use reservation, checkout/payment, and ticket routes.
- No standalone ticket-class CRUD endpoint exists. `/admin/ticket-classes` is a read-only list; pricing is managed through the two price routes.
- Stadium topology has read endpoints plus seat status update; no APIs create/delete stands, sections, rows, or seats.
- There is no customer wallet top-up/withdrawal endpoint; wallet changes are finance/super-admin adjustments and system-generated credits/refunds.
- M-Pesa callbacks require a callback token path and are not browser-facing payment confirmation endpoints.
- No pagination contract or general-purpose match, ticket, payment, or reservation search/filter endpoint is implemented.
- `GET /api/v1/matches/{id}` and admin match routes serialize JPA entities rather than dedicated response DTOs.
- No role is granted merely by the `/admin` URL prefix. Use the exact per-route role matrix; e.g., support cannot approve refunds, reporting-only cannot read wallet report, and only super-admin manages staff.
- Actuator metrics/Prometheus endpoints are not exposed by the current `management.endpoints.web.exposure.include=health,info` setting.
