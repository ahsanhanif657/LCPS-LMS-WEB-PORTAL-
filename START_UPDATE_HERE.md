# LCPS LMS — backend repair patch

This is an incremental source patch for the existing LCPS LMS repository. It is
not a replacement project and does not contain or modify your hosted database,
accounts, credentials, uploaded files, environment variables, or deployment.

## Apply on Windows

1. Keep your existing project and its current working link unchanged. Do not
   deploy this patch or point it at the production Turso database yet.
2. Extract this ZIP into a separate folder, outside your existing project.
3. Double-click `APPLY_UPDATE.cmd` and paste the path to the existing project
   folder (the folder containing `package.json`).
4. The updater backs up every source file it will replace into the sibling
   `LCPS_LMS_source_backups` folder before copying anything. It does not copy
   `.env` files, database files, uploads, `.git`, or `node_modules`.
5. Open the existing project in VS Code. Use the project's required Node.js 24
   runtime, then run:

   ```powershell
   npm.cmd ci
   npm.cmd run typecheck
   npm.cmd run format:check
   npm.cmd test
   npm.cmd run build
   ```

6. Verify using an isolated local/test database. Do not use the production
   `TURSO_DATABASE_URL` for this verification. The app now refuses to perform
   pending schema/data migrations against a remote Turso database during normal
   startup. Remote migrations must be run separately with `npm.cmd run db:migrate
-- --remote-backup-confirmed` only after a provider snapshot has been created
   and verified.
7. Do not push or deploy until the local verification results have been
   reviewed and production migration status has been checked separately.

## What this patch changes

- Fixes announcement deletion so a `SUPER_ADMIN` role label alone does not
  grant system-principal privileges. The real college owner remains authorized.
- Applies pending local SQLite/libSQL schema and compatibility updates inside
  one write transaction, with a schema re-check after acquiring the write lock.
- Prevents normal application startup from silently migrating a remote Turso
  database. The explicit migration script now uses a write transaction and
  requires the remote-backup confirmation flag.
- Improves readability of backend, database, security and test code using
  consistent formatting and shorter wrapped expressions.
- Adds regression coverage for the Super Admin principal boundary and the
  approved three-role combination already supported by the role policy.
- Documents the existing frontend, API, domain, database and security folders.

## Frontend and live-site boundary

No frontend page, React component, CSS file, layout, navigation, or visual asset
is included in this repair patch. API route formatting is included, but API
contracts and response shapes are not intentionally changed. No live URL is
changed by applying source files locally. A deployment is a separate action and
must wait for verification.
