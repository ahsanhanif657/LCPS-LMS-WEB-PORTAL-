-- Phase 1 rollback for 0016_multi_role_foundation.sql.
-- Run only against a verified disposable/restorable SQLite/libSQL database.
-- Legacy users, credentials, HOD scopes, offerings, and teaching assignments are
-- intentionally not touched. Restore from a pre-migration snapshot for rollback
-- if the target SQLite runtime cannot DROP COLUMN.

DROP TRIGGER IF EXISTS "user_roles_combination_update_guard";
DROP TRIGGER IF EXISTS "user_roles_role_change_guard";
DROP TRIGGER IF EXISTS "user_roles_combination_insert_guard";
DROP TRIGGER IF EXISTS "user_roles_treasurer_guard";

DROP TABLE IF EXISTS "userRolePermissions";
DROP TABLE IF EXISTS "studentProfiles";
DROP TABLE IF EXISTS "teacherProfiles";
DROP TABLE IF EXISTS "hodDepartmentScopes";
DROP TABLE IF EXISTS "adminRoleScopes";
DROP TABLE IF EXISTS "userRoles";

DELETE FROM settings WHERE key='multi_role_foundation_backfill_0016';

-- SQLite 3.35+ / supported libSQL runtimes can drop the additive session column.
ALTER TABLE "loginSessions" DROP COLUMN "activeRole";
