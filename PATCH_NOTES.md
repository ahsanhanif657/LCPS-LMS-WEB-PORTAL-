# Patch notes — LCPS LMS backend repair

## Base

This patch is based on the uploaded project snapshot at commit `b088217`
(`Backend updated`). The patch is intended for the matching existing project
state, not for an unrelated or older checkout.

## Repairs

1. **Announcement authorization:** only `ADMIN`, the actual system principal
   (`SUPER_ADMIN` with `systemPrincipal === true`), or the announcement author
   can bypass the HOD department-scope check. A role string by itself is not
   sufficient to claim Super Admin authority.
2. **Migration atomicity:** schema migrations, administrator guard repair,
   legacy STAFF retirement, owner-role normalization, compatibility columns,
   data backfill and private-file metadata table creation now run in one
   libSQL write transaction. The migration plan is re-evaluated after the
   transaction acquires its write lock to reduce concurrent-startup races.
3. **Regression tests:** the integration suite now checks the Super Admin
   system-principal boundary, verifies that `ADMIN + TEACHER + STUDENT` is
   accepted by both application and database policy while `STUDENT + REGISTRAR`
   is rejected, and checks that the owner can enter the Student portal without
   changing the stored `users.role='SUPER_ADMIN'` identity.
4. **Maintainability:** backend and security source files are formatted with a
   consistent print width. Existing frontend files are intentionally excluded.

## Not changed

- Frontend components, styles, layout, visual assets and navigation.
- Existing route URLs, authentication endpoints or API response contracts.
- Production database contents, schema, accounts, passwords or uploaded files.
- Environment variables, deployment configuration, Git history or live hosting.

## Verification status

- TypeScript check: passed in the available environment after the changes.
- Prettier formatting: applied to backend and test sources.
- SQLite migration SQL: 157 statements applied successfully to an isolated
  SQLite fixture; the approved three-role combination was accepted, a disallowed
  pair was rejected, and integrity/foreign-key checks passed. SQLite DDL rollback
  was also verified in an isolated transaction.
- Full integration suite/build: not yet confirmed in this Linux execution
  environment because the uploaded `node_modules` contains the Windows esbuild
  binary, while this environment requires Linux esbuild. Reinstall dependencies
  with `npm ci` under Node.js 24 on the target Windows machine before treating
  the full suite/build as passed.
- Production Turso/Vercel: not accessed or modified.
