# Demonstration Guide

This guide describes the current customer, staff, and gate flows. It does not claim that external payments, email, or every role-specific workflow has been configured or tested.

## Before the demonstration

1. Follow the [root installation instructions](../README.md) and restore the synthetic database with [database/restore.ps1](../database/restore.ps1).
2. Start the backend and frontend. Confirm `http://localhost:8080/actuator/health` reports `UP`.
3. Use the seeded public fixture to demonstrate match discovery. The seed contains no customer accounts, staff accounts, payments, tickets, or QR codes.
4. For authenticated areas, register a local demonstration customer at `/register`. Do not use a real customer's personal information.
5. To demonstrate staff screens, create a local-only first administrator using the optional `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PHONE`, and `BOOTSTRAP_ADMIN_PASSWORD` settings. All four are required together; the password must be at least 12 characters. Remove these bootstrap settings after the administrator has been created. A super administrator can then create role-specific staff accounts.
6. Do not configure production credentials or enable payment actions for a presentation. There are no seeded demo accounts or simulated M-Pesa payments.

## Customer demonstration

### 1. Open the application and register

- Open the Vite URL printed by `npm run dev`, normally `http://127.0.0.1:5173`.
- Choose **Create account** (or open `/register`).
- Enter a local demonstration name, email, phone number, and password of at least eight characters.
- Registration signs the new customer in. Sign in later at `/login`.

The frontend keeps access and refresh tokens in memory; refreshing the browser requires signing in again.

### 2. View matches and ticket classes

- From the customer home page, choose **Explore matches** or open `/customer/matches`.
- Open the seeded synthetic fixture to see match details, its four ticket classes, prices, and current availability.
- Availability and sale windows are returned by the backend. A seat is not reserved merely by viewing it.

### 3. Select a ticket class and a specific seat

- On the match page, choose **Choose a seat**.
- Select a stand, a section (which determines the ticket class), and one available seat.
- Review the displayed match, class, seat, and price before continuing.

Seat selection is for one customer at a time; the database confirms availability when a reservation is created.

### 4. Make a reservation

- Choose **Continue** from the seat summary to create the reservation.
- The backend creates a temporary hold (10 minutes) and returns a reservation reference and expiry time.
- Continue to checkout before the hold expires, or cancel the reservation from its review screen.

The demo seed's seats are shared state. Avoid claiming a seat is available unless the application currently shows it as available.

### 5. Checkout and payment

- Review the reservation and select from the payment contribution options displayed by checkout.
- The backend applies eligible ticket-wallet credit and loyalty points according to its rules; M-Pesa covers an eligible remainder.
- Checkout is asynchronous. The UI shows payment status and only a backend-confirmed successful payment can issue a ticket.

**Safety:** Do not submit a checkout or M-Pesa request during a presentation unless the backend has been deliberately configured with authorized Safaricom sandbox credentials, a test phone, and reachable HTTPS callback URLs. The project does not simulate successful payments. Never use live credentials or a real customer's phone for a demo. If payment is not configured, demonstrate the checkout screen and stop before submitting.

### 6. View the digital ticket

After a genuine sandbox or otherwise authorized payment is confirmed:

- Open **My tickets** (`/customer/tickets`) and select the issued ticket.
- Review its ticket number, class, seat, status, and backend-issued QR code.
- Use **Download official PDF** to download the ticket PDF.

The synthetic database has no purchased tickets, so this part requires a completed, confirmed checkout; it cannot be shown from the seed alone.

## Gate attendant demonstration

- A super administrator creates a gate attendant account under `/admin/gate-attendants`.
- Sign in as that attendant and open `/gate/scanner`.
- Select the current published match, allow camera access, and scan the QR code from a valid issued ticket.
- Review the backend result and recent scan history.

Camera scanning requires HTTPS or `localhost` and browser camera permission. Use a disposable demo ticket: the first accepted scan consumes it, and subsequent scans are reported as already used. No QR code is present until a ticket is issued.

## Administrative demonstration

All staff routes are protected by backend roles; creating a browser link does not grant access. Sign in with an account that has the required role.

- **Super admin:** staff/gate-attendant account administration, role and status management, customers, and overall system administration.
- **Ticketing manager:** matches, publication and lifecycle, ticket prices, discounts, stadium inventory, reservations, and ticket operations.
- **Stadium admin:** inspect the fixed stadium layout and change eligible seat availability.
- **Finance officer:** payment inspection/reconciliation, refund review, loyalty settings, wallet inspection/adjustments, financial reports, and audit data where authorized.
- **Customer support:** customer and reservation support, plus refund request submission/tracking for customers; cannot approve or execute refunds.
- **Reporting officer:** authorized reports and audit logs.

Use `/admin` for the staff dashboard. The specific navigation items depend on the signed-in role. Avoid changing or cancelling the seeded fixture during a repeatable demonstration.

## Wallet and loyalty

- A customer can view ticket-wallet credit at `/customer/wallet` and loyalty balances at `/customer/loyalty`.
- Ticket-wallet credit and loyalty points are separate balances. Eligible credit or points can be applied during checkout under backend rules.
- The seed does not create customer balances or transactions. Wallet credit is not customer-top-up or withdrawal functionality; finance-authorized staff can grant/adjust credit. Loyalty settings are managed by finance officers or super administrators.

Show the empty/zero balance if no eligible records exist. Do not claim a balance or reward was granted unless the backend reports it.

## Refund workflow

The current frontend provides finance staff with refund review, approval/rejection, and manual resolution at `/admin/refunds`, but it does not provide a customer-facing refund-request form. Customer refund requests are available through the authenticated API documented in the [frontend API integration guide](../stadium-ticketing-backend/docs/FRONTEND_API_INTEGRATION_GUIDE.md): `POST /api/v1/payments/{paymentId}/refund-requests` with a non-empty `reason`.

To discuss the workflow without an existing payment, explain the sequence rather than creating one:

1. A customer submits a refund request for an eligible payment.
2. Finance reviews the request and may approve or reject it.
3. Approving an M-Pesa refund can initiate an external reversal. Use only an authorized sandbox configuration for a live workflow demonstration.
4. An uncertain reversal requires independent finance evidence and manual resolution; callback arrival alone does not establish settlement.

Never approve a real or sandbox reversal without authorization. The demo seed has no payment/refund records.

## Configuration that limits the demo

- **M-Pesa:** Safaricom-issued sandbox credentials, callback token, and reachable HTTPS callbacks are needed to demonstrate the provider flow. Live credentials must not be used for demonstrations. Simulation is unsupported and disabled.
- **Email:** SMTP settings are needed for password-reset email delivery. Registration does not supply a demo account; password recovery cannot be demonstrated without a working mail service and access to its recipient mailbox.
- **Staff screens:** require a configured bootstrap super admin or an existing authorized staff account. The seed creates none.
- **Tickets and QR scanning:** require an authorized checkout that produces a confirmed payment and ticket.
- **Refunds:** require an eligible payment and authorized finance role; an M-Pesa reversal is an external financial action.

## Related documentation

- [Installation and configuration](../README.md)
- [Backend roles, environment variables, and API overview](../stadium-ticketing-backend/README.md)
- [Database seed and restore behavior](../database/README.md)
- [Troubleshooting](TROUBLESHOOTING.md)
