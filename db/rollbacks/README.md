# 0016 rollback

`0016_multi_role_foundation.rollback.sql` removes only the additive Phase 1
tables, triggers, backfill marker, and `loginSessions.activeRole` column. It does
not delete legacy users or credentials and does not modify `users.role`,
`hodScopes`, offerings, or teaching assignments.

Before execution:

1. Verify `TURSO_DATABASE_URL` targets the intended disposable/restorable database.
2. Confirm it is not production and contains no production data.
3. Take/restorable snapshot.
4. Confirm the SQLite/libSQL runtime supports `ALTER TABLE ... DROP COLUMN`.

If column removal is unsupported, restore from the verified pre-migration
snapshot rather than manually deleting legacy data.
