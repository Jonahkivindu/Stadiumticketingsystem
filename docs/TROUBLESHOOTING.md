# Troubleshooting

Use a local demonstration database only. Do not point setup, Flyway, or tests at a production database or at development/test data that must be preserved. Never paste passwords, JWT keys, M-Pesa credentials, callback tokens, or private connection strings into issues or logs.

## Java and Maven

**`java` is not recognized or the Java version is wrong**

- Install a JDK (not only a JRE) for Java 21 and make it available on `PATH`.
- Check `java -version` and `JAVA_HOME`.
- Open a new PowerShell window after changing system environment settings.

**The Maven wrapper cannot start or download Maven**

- Run commands from the correct module directory and use `.\mvnw.cmd` on Windows.
- Check network/proxy access if the wrapper cannot download its configured Maven distribution or dependencies.
- Keep the wrapper files and `pom.xml` intact; do not install a different Maven version as a workaround for a project error.

**Backend compilation or startup fails**

- Read the first root-cause exception in the Maven output.
- Confirm Java 21 is the active JDK, required environment variables are set in the same process, and the database is reachable.
- Check the backend's [configuration reference](../stadium-ticketing-backend/README.md). Do not include secret values when sharing logs.

## PostgreSQL

**`psql`, `createdb`, or `pg_dump` is not recognized**

- Install PostgreSQL 17 command-line tools and add its `bin` directory to `PATH`.
- Confirm with `psql --version`, `createdb --version`, and `pg_dump --version`.

**The local server is unavailable or authentication fails**

- Confirm the PostgreSQL 17 service is running and listening on the host/port you selected.
- Verify the local role and password outside the application. Do not put credentials in `DATABASE_URL`; set `DB_USERNAME` and `DB_PASSWORD` separately.
- The restore role needs `CREATEDB`. The new database owner needs schema permissions for Flyway.
- Use `-PgPort` with `database/restore.ps1` if PostgreSQL uses a non-default port.

**The restore script says the database already exists**

- The script deliberately refuses to overwrite an existing database. Choose a new database name, for example `stadium_ticketing_demo_2`, and use that same name in `DATABASE_URL`.
- Do not drop or clear an existing database to make the script pass.

## Flyway and restore

**Flyway cannot connect or reports a missing database**

- Restore first using a new local database name, for example `.\database\restore.ps1 -DatabaseName stadium_ticketing_demo_2`.
- Confirm `DATABASE_URL` uses the same local host, port, and database name. The URL shape is `jdbc:postgresql://localhost:5432/<database>`.
- Confirm `DB_USERNAME` and `DB_PASSWORD` are available to the process running Maven.

**PostgreSQL version validation fails**

- The setup requires PostgreSQL 17. Set `DB_USERNAME` to your local role and confirm the server version with `psql -h localhost -p 5432 -U $env:DB_USERNAME -d postgres -c "SHOW server_version;"`.
- A client binary's version alone does not prove which server the connection reached.

**A migration or seed fails**

- Keep the Maven/PowerShell error output private and remove credentials before sharing it.
- The restore script leaves a newly created database in place if migration or seed execution fails so it can be inspected; it does not run cleanup SQL.
- Inspect that new database's Flyway history and server logs. For a fresh retry, use a different new database name after inspection. Do not edit an already-applied migration or drop a database as an automatic fix.

**Inspect the database**

Set `DB_USERNAME` to the local database role and run these commands from PowerShell, changing the example database name/port if needed:

```powershell
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "\dt"
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "SELECT version, success FROM flyway_schema_history ORDER BY installed_rank;"
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "SELECT count(*) AS seats FROM seats;"
psql -h localhost -p 5432 -U $env:DB_USERNAME -d stadium_ticketing_dev -c "SELECT count(*) AS match_inventory FROM match_seat_inventory;"
```

`psql` prompts for a password when required; do not put it in a command argument.

## Node.js, npm, and Vite

**`npm ci` fails or Vite reports an unsupported Node version**

- Use Node.js `^20.19.0` or `>=22.12.0` and a compatible npm version.
- Run `npm ci` from `stadium-ticketing-frontend`, where `package-lock.json` is located.
- If changing Node versions, open a fresh shell and verify with `node --version` and `npm --version`.

**Frontend tests or build fail**

- Re-run `npm ci` in the frontend module and inspect the first test/build error.
- Use `npm run test` for Vitest and `npm run build` for the production bundle.
- A Vite warning about a large chunk is not itself a build failure; verify the command exit code.

## CORS and frontend/backend connection

**The page loads but browser API requests report a CORS error**

- Set backend `CORS_ALLOWED_ORIGINS` to the exact frontend origin, including scheme, host, and port. With the current Vite configuration, the default is `http://127.0.0.1:5173`.
- Set `FRONTEND_URL` separately if password-reset links should open the local frontend.
- Restart the backend after changing its environment. Do not use `*` as a production CORS allow-list.

**The frontend is calling the wrong backend**

- Set `VITE_API_BASE_URL` to the API base, including `/api/v1`, for example `http://localhost:8080/api/v1`.
- Vite reads this value at startup/build time. Restart the dev server or rebuild after changing it.
- Confirm the backend is running at the configured port and check `http://localhost:8080/actuator/health`.
- Do not put database credentials, tokens, or other secrets in `VITE_*` variables; Vite exposes them to browser code.

**The API is reachable but authenticated pages return 401**

- Sign in again. Access and refresh tokens are held in memory and are not persisted across browser reloads.
- Confirm the API URL points to the same backend that issued the login response. Do not copy tokens into documentation or issue reports.

## Email and M-Pesa

- Password-reset email requires a reachable SMTP server and correctly set `SMTP_*` values.
- Checkout and reversals require deliberately configured authorized Safaricom credentials and public HTTPS callback URLs. No simulated-success mode is implemented.
- Never test payment/reversal actions with live credentials as a troubleshooting step. A callback by itself is not proof of settlement.

See the [database setup guide](../database/README.md), [backend configuration](../stadium-ticketing-backend/README.md), and [demonstration guide](DEMONSTRATION_GUIDE.md) for setup-specific details.
