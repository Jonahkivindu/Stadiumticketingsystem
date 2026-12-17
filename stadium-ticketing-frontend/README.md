# Stadium Ticketing frontend

React, JavaScript, and Vite foundation for the existing Stadium Ticketing backend.

## Run locally

```powershell
npm install
npm run dev
```

Set `VITE_API_BASE_URL` in a local `.env` file when connecting to the backend. The default is `http://localhost:8080/api/v1`.

## Current milestone

The customer home, match listings, event details, seat selection, reservations, checkout, tickets, wallet, loyalty, and profile flows use backend APIs. Login, customer registration, forgot-password, reset-password, password changes, refresh-token rotation, and logout use the authentication endpoints.

The admin and gate areas use backend data and role-restricted routes. Unavailable modules are labeled explicitly and do not show mock records or simulated mutations.

`src/services/api.js` is the shared Axios client. The customer auth context keeps access and refresh tokens in memory only; it uses the backend's one-time refresh-token rotation and does not add browser storage. Reloading the page requires signing in again. PDF ticket downloads use `src/services/ticketDownloads.js` and Axios blob responses, separate from JSON response handling.
