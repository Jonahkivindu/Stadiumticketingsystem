# Frontend API Integration Guide

## Base URL and authentication

Development base URL: `http://localhost:8080/api/v1`.

Register with `POST /auth/register` and log in with `POST /auth/login`. Send the returned access token on protected requests:

```javascript
const API_BASE = "http://localhost:8080/api/v1";

fetch(`${API_BASE}/customers/me`, {
  headers: { Authorization: `Bearer ${accessToken}` }
});
```

`POST /auth/refresh`, `/auth/logout`, and `/auth/change-password` manage the token/session and password lifecycle. For password recovery, call `POST /auth/forgot-password` with `{ "email": "customer@example.com" }`; the API always returns `202` for an accepted request. The configured mail sender emails a 30-minute link to the frontend. The frontend submits `{ "token": "<link-token>", "newPassword": "<new-password>" }` to `POST /auth/reset-password`.

## Match discovery and seating

- `GET /matches`, `GET /matches/{id}`, and `GET /stadium` are public. Match discovery includes only published, scheduled matches. Matches are single-stadium events and do not depend on team records.
- `GET /matches/{id}/stands`, `GET /matches/{id}/seat-map`, `GET /matches/{id}/stands/{standId}/sections`, and `GET /matches/{id}/sections/{sectionId}/seats` return the match-specific layout and inventory only while the published match is scheduled and its sales window is open.
- `GET /matches/{matchId}/ticket-availability` returns inventory only while the published match is scheduled and its sales window is open.
- `GET /matches/{matchId}/prices` returns active ticket-class prices.

## Customer purchase flow

1. `POST /reservations` with `{ "matchId": 1, "seatId": 10 }` creates a 10-minute seat hold. A customer may hold or own at most one seat for a match.
2. `POST /reservations/{id}/checkout` starts checkout:

   ```json
   {
     "phoneNumber": "0712345678",
     "walletAmount": 500,
     "pointsToRedeem": 100
   }
   ```

   `walletAmount` and `pointsToRedeem` are optional. If `walletAmount` is omitted, eligible ticket-wallet credits are applied first, up to the ticket price. Any remaining eligible balance can be covered by loyalty points, then M-Pesa. Wallet credits are separate from loyalty points and are restricted to their eligible match/class when applicable. M-Pesa amounts must be whole KES. Loyalty redemption must be enabled and configured by an administrator.
   The response includes `id`, `reservationId`, `method`, `status`, `amount`, `walletAmount`, `pointsUsed`, `pointsValue`, `mpesaAmount`, `checkoutRequestId`, and `receiptNumber`.
3. Poll `GET /payments/{id}/status` or `GET /customers/me/payments` until the payment is `SUCCESSFUL` or terminally failed. Tickets are issued only after confirmed checkout.
4. Use `GET /customers/me/tickets`, `GET /tickets/{id}`, and `GET /tickets/{id}/download` to view and download purchased tickets. The download returns `application/pdf`; fetch it as a `Blob`. `GET /tickets/{id}/status` returns the current ticket status. `GET /customers/me/reservations` and `GET /reservations/{id}` expose reservation status. `POST /reservations/{id}/cancel` releases an active hold.
5. `GET /customers/me/dashboard` returns the customer overview. `GET /customers/me/loyalty` and `GET /customers/me/loyalty/transactions` return loyalty balance and history. `GET /customers/me/wallet` and `/customers/me/wallet/transactions` return ticket-credit balance and history. `GET /customers/me/rollovers` returns ticket rollover status.

## Other endpoints

- Public catalog: `GET /matches`, `GET /matches/{id}`, `GET /stadium`, and `GET /discounts`. These routes do not require a bearer token. The discounts route lists only active offers within their start/end dates that have remaining ticket capacity; discount administration remains under `/admin/discounts`.
- Customer profile: `GET /customers/me`, `PUT /customers/me`.
- Gate staff: `POST /gate/scans/validate`, `GET /gate/scans/recent`, and `GET /gate/scans/{id}`. The scan request requires both `qrToken` and the current `matchId`; a mismatch returns `WRONG_MATCH`. A successful first scan changes `VALID` to `USED`; subsequent scans return `ALREADY_USED`. Scans for cancelled, postponed, or completed matches return `MATCH_CANCELLED`, `MATCH_POSTPONED`, or `MATCH_COMPLETED` without consuming the ticket. A postponed match's tickets remain valid after it is rescheduled.
- Ticketing manager: `GET|POST /admin/matches`, `PUT /admin/matches/{id}`, publish/unpublish, cancel, postpone, complete, and reschedule actions, discount create/update, and ticket-class pricing. `POST /admin/matches/{id}/complete` is allowed after kickoff. `PUT /admin/matches/{id}/reschedule` accepts a future `kickoffAt` and optional `salesOpenAt`/`salesCloseAt`; it returns a postponed match to `SCHEDULED` without changing its tickets.
- Stadium administrator and ticketing manager: inspect `/admin/stands`, `/admin/sections`, `/admin/seats`, and `/admin/ticket-classes`; filter sections by `standId` and seats by `sectionId`. `PATCH /admin/seats/{id}/status` accepts `{"status":"ACTIVE"}` or `{"status":"UNAVAILABLE"}`. The seeded topology is fixed; a seat cannot be disabled while held or booked.
- Finance officer: loyalty settings, refund review, payment reconciliation (`POST /admin/payments/{paymentId}/reconcile`), wallet inspection and adjustments, reports, and audit logs. Reconciliation queries Daraja for an existing checkout; it does not initiate an STK Push. Payments with missing or unusable checkout IDs are listed by `GET /admin/payments/unresolved`; record a review note with `POST /admin/payments/{paymentId}/manual-review`. These payments remain pending and are never automatically charged again.
- Customer support: customer listing, reservation/ticket lookups, and refund request submission/tracking for customers through `POST /admin/customers/{customerId}/payments/{paymentId}/refund-requests` and `GET /admin/customers/{customerId}/refunds`. Support staff cannot approve or execute refunds. Account suspension remains super-admin only.
- Reporting officer: reports and audit logs. Gate attendants: ticket validation and scan history.
- Super admin: all administrative operations, including staff listing and creation (`GET|POST /admin/staff`), staff status changes (`PATCH /admin/staff/{id}/status`), password resets (`PATCH /admin/staff/{id}/password`), role changes (`PATCH /admin/staff/{id}/role`), gate-attendant accounts (`GET|POST /admin/gate-attendants`), and customer account status changes.

Administrative reports are available to reporting officers, finance officers, and super administrators at `GET /admin/reports/financial`, `/sales`, `/attendance`, and `/refunds`. `GET /admin/reports/wallets` is restricted to finance officers and super administrators. The legacy `GET /admin/reports` summary reports `revenueKes`/`netRevenueKes` after completed refunds and also exposes `grossSuccessfulPaymentsKes` and `completedRefundsKes`.

The financial report separates gross successful payment value, M-Pesa collections, wallet contributions, loyalty value, completed refund portions, net payment value after completed refunds, and net M-Pesa collections. The sales report separates issued, valid, used, cancelled, refunded, expired, rollover-pending, and rolled-over tickets from confirmed/cancelled/expired bookings. Attendance reports distinguish unique validated attendance, successful scans, duplicate scans, denied scans, and total scan attempts. Refund reports group requested, processing, rejected, failed, and completed refunds with their M-Pesa, wallet-credit, and loyalty portions. Wallet reports show current lot balances and transaction totals without treating transaction-history rows as wallet balances.

Customers submit full-refund requests with `POST /payments/{paymentId}/refund-requests` and track them with `GET /customers/me/refunds`. Customer-support staff may submit and track requests for an identified customer; only finance officers and super administrators can approve or reject them through `/admin/refunds`. Those roles can inspect a refund's provider references, callback status, and audit history with `GET /admin/refunds/{refundId}/review`. If a reversal outcome remains uncertain, use `POST /admin/refunds/{refundId}/manual-resolution` with a resolution (`CONFIRMED_COMPLETED`, `CONFIRMED_FAILED`, or `UNRESOLVED`), a review note, and an external evidence reference. `CONFIRMED_COMPLETED` also requires the verified Daraja transaction ID; staff must verify the evidence in the Daraja portal before recording it. The workflow never resubmits a reversal automatically. A completed refund returns the wallet-funded share to the ticket wallet and reverses loyalty earning/redemption independently. Refund responses include `amount`, `walletAmountToReturn`, and `pointsToReturn`.

Ticket-wallet credits cannot be topped up by customers or withdrawn. Finance officers grant or adjust credits with `POST /admin/wallets/{customerId}/adjustments` and `{ "amount": 500, "reason": "Service recovery", "reference": "CASE-123" }`; positive grants and refund credits expire after 90 days. An unused, unscanned ticket from a completed match is automatically rolled over to the next published match accepting ticket sales. Its class is preserved when available; otherwise the next eligible class is assigned. If no eligible match exists, the rollover remains pending. Spending rollover credit completes the rollover and records any wallet difference. Refunds return the wallet-funded share to the ticket wallet; loyalty points are returned/reversed separately.

If a rollover's destination match is cancelled before the replacement ticket is purchased, its existing credit is retained and returned to pending rollover. The next eligible published match is selected under the same chronological, sales-window, inventory, and ticket-class rules. This does not create an M-Pesa refund; original paid-ticket refunds continue to require a customer request and finance approval.

All protected requests require a bearer access token. Customer purchase/profile routes require the customer role; gate routes require a gate attendant or super-admin role. Administrative routes use least-privilege role checks rather than a blanket super-admin restriction.

## Fetch examples

```javascript
const headers = {
  Authorization: `Bearer ${accessToken}`,
  "Content-Type": "application/json"
};
const reservation = await fetch(`${API_BASE}/reservations`, {
  method: "POST",
  headers,
  body: JSON.stringify({ matchId, seatId })
}).then(r => r.json());
const payment = await fetch(`${API_BASE}/reservations/${reservation.id}/checkout`, {
  method: "POST",
  headers,
  body: JSON.stringify({ phoneNumber: "0712345678", walletAmount: 0, pointsToRedeem: 0 })
}).then(r => r.json());
const pdfResponse = await fetch(`${API_BASE}/tickets/${ticketId}/download`, {
  headers: { Authorization: `Bearer ${accessToken}` }
});
const ticketPdf = await pdfResponse.blob();
```

## Payment integration notes

Configure Daraja credentials and publicly reachable HTTPS callback URLs before enabling live checkout. The STK callback endpoint is `POST /payments/mpesa/callback/{MPESA_CALLBACK_TOKEN}`; reversal result and timeout callbacks use `/payments/mpesa/reversal-callback/{MPESA_CALLBACK_TOKEN}` and `/payments/mpesa/reversal-timeout/{MPESA_CALLBACK_TOKEN}`. Use the same long random token in all URLs and `MPESA_CALLBACK_TOKEN`, and redact callback paths from proxy access logs. Callbacks are durably recorded but do not independently settle payments or refunds: payment completion requires a conclusive authenticated Daraja STK Query, and reversal outcomes remain `PROCESSING` pending independent finance verification. The backend periodically queries Daraja for pending STK requests if a callback is missed. Reversal callbacks are persisted before acknowledgment and retried if the provider conversation IDs have not yet been committed; this requires migration V15, intended to follow V14 in this checkout's canonical migration sequence. Verify the current Flyway history on `stadium_ticketing_test` before applying it. M-Pesa simulation is intentionally unsupported; a simulated callback is not considered proof of payment. Late successful payments are recorded for manual refund review and do not issue a ticket automatically. An ambiguous reversal outcome remains `PROCESSING` and is not automatically retried.

## Errors

Errors use a JSON body containing `timestamp`, `status`, `code`, and `message`. Validation errors include an `errors` map. Common conflict codes include `SEAT_NOT_AVAILABLE`, `RESERVATION_EXPIRED`, and `CUSTOMER_ALREADY_HAS_TICKET_FOR_MATCH`.

Sensitive login requests are limited after repeated failures per client-address/email pair; password reset emails are throttled per account. Production deployments should also apply gateway-level rate limits because in-process limits are not shared across multiple backend instances. CORS origins come from `CORS_ALLOWED_ORIGINS`; HTTPS termination is expected at the production proxy.
