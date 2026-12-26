-- 0017 rollback: remove only 0017 guards/policy/session guards and marker.
-- Restore 0016 snapshot/backup if 0016 combination behavior is required.

DROP TRIGGER IF EXISTS "login_sessions_active_role_update_guard";
DROP TRIGGER IF EXISTS "login_sessions_active_role_insert_guard";
DROP TRIGGER IF EXISTS "user_roles_compatibility_update_guard";
DROP TRIGGER IF EXISTS "user_roles_compatibility_insert_guard";
DROP TRIGGER IF EXISTS "user_roles_owner_institution_update_guard";
DROP TRIGGER IF EXISTS "user_roles_owner_institution_insert_guard";
DROP TRIGGER IF EXISTS "user_roles_super_admin_institution_update_guard";
DROP TRIGGER IF EXISTS "user_roles_super_admin_institution_guard";

DROP TABLE IF EXISTS "institutionalRoleCompatibility";
DROP TABLE IF EXISTS "institutionalRoles";
DELETE FROM "settings" WHERE "key"='super_admin_separation_0017';

