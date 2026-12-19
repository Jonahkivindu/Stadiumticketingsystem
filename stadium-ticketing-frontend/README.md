# Stadium Ticketing Frontend

React single-page application for the Stadium Ticketing System. It calls the Spring Boot backend; it does not connect directly to PostgreSQL.

## Requirements and installation

- Node.js `^20.19.0` or `>=22.12.0` (required by Vite 7).
- npm.

From this directory, install the locked dependencies:

```powershell
npm ci
```

## Backend connection and environment

The shared Axios client uses `VITE_API_BASE_URL`. Its default is `http://localhost:8080/api/v1`. Set the variable before starting Vite or building if the backend uses another host or port:

```powershell
$env:VITE_API_BASE_URL = 'http://localhost:8080/api/v1'
```

Vite reads `VITE_*` values at build time. Restart the dev server or rebuild after changing them. Do not put credentials, JWTs, callback tokens, or any secret in a `VITE_*` variable; those values are exposed to browser code.

The backend must allow the exact frontend origin in `CORS_ALLOWED_ORIGINS`. The current Vite configuration binds to `127.0.0.1` and normally serves at `http://127.0.0.1:5173`; add that origin to the backend's development CORS setting. `FRONTEND_URL` is a separate backend setting used for password-reset links. See the [backend configuration](../stadium-ticketing-backend/README.md).

## Development

With the backend running and reachable at the configured API URL:

```powershell
npm run dev
```

Open the local URL printed by Vite. Public match discovery can be viewed without signing in. Customer reservations, checkout, tickets, wallet, loyalty, and profile routes require a customer account. Staff and gate routes require the corresponding backend role.

## Build and preview

```powershell
npm run build
npm run preview
```

The build produces static files in `dist/`; `npm run preview` serves that build locally. Set `VITE_API_BASE_URL` before `npm run build` so the production bundle points at the intended backend. The backend must also allow the deployed frontend origin (or the preview origin printed by Vite) through its CORS configuration.

## Mobile Gate Attendance and installation

The application can be installed from its web app manifest. Android Chrome offers **Install app** or **Add to Home screen** from the browser menu. On iPhone, open the site in Safari, use **Share**, then choose **Add to Home Screen**.

Camera scanning requires a secure browser context: use HTTPS on deployed or LAN sites, or localhost for local development. Plain HTTP deployments cannot access the camera. Ticket verification always requires a live connection to the backend; the app does not cache tickets, QR credentials, authentication tokens, or verification responses for offline use. The current authentication session is held in memory, so a reload or fresh app launch requires signing in again.

The manifest provides install metadata and icons only. No service worker or offline verification has been added.

## Tests

```powershell
npm run test
```

Vitest runs the frontend suite in a simulated DOM environment. This is not a substitute for checking a deployment against its configured backend.

## Implemented areas and limits

- Customer registration, sign-in, password recovery, profile, match browsing, ticket-class pricing, seat selection, reservations, checkout/status, tickets and PDF downloads.
- Ticket wallet and loyalty balance views.
- Role-restricted administration and gate-scanning pages connected to backend data.
- Customer refund requests currently have no customer-facing form in this frontend; the backend request API is documented in the backend integration guide.

Unavailable modules do not show mock records or simulated mutations. The customer auth context keeps access and refresh tokens in memory only; reloading the page requires signing in again. QR values are supplied by the backend for issued tickets; no code is fabricated when the backend does not return one.

See the [demonstration guide](../docs/DEMONSTRATION_GUIDE.md), [troubleshooting guide](../docs/TROUBLESHOOTING.md), and [API integration guide](../stadium-ticketing-backend/docs/FRONTEND_API_INTEGRATION_GUIDE.md).
