import nextEnv from '@next/env';
import { createClient } from '@libsql/client';
import {
  migrations,
  supplementalMigrations,
  multiRoleFoundationBackfillStatements,
} from '../db/migrations.ts';
import { resolve } from 'node:path';

nextEnv.loadEnvConfig(process.cwd());

const url = process.env.TURSO_DATABASE_URL;
const remoteBackupConfirmed = process.argv.includes('--remote-backup-confirmed');

if (!url) {
  console.error('Set TURSO_DATABASE_URL to the existing SQLite file or Turso database.');
  process.exitCode = 1;
} else {
  const client = createClient({
    url,
    ...(process.env.TURSO_AUTH_TOKEN ? { authToken: process.env.TURSO_AUTH_TOKEN } : {}),
  });

  const query = async (executor, sql, args = []) => executor.execute({ sql, args });

  const hasObject = async (executor, type, name) => {
    const result = await query(
      executor,
      'SELECT 1 FROM sqlite_master WHERE type=? AND name=? LIMIT 1',
      [type, name],
    );
    return result.rows.length > 0;
  };

  const hasColumn = async (executor, table, column) => {
    const result = await query(executor, `PRAGMA table_info("${table.replaceAll('"', '""')}")`);
    return result.rows.some((row) => row.name === column);
  };

  const hasRows = async (executor, sql) => (await query(executor, sql)).rows.length > 0;

  async function migrationPlan(executor) {
    const foundationBackfillComplete =
      (await hasObject(executor, 'table', 'settings')) &&
      (await hasRows(
        executor,
        "SELECT 1 FROM settings WHERE key='multi_role_foundation_backfill_0016' LIMIT 1",
      ));
    const superAdminSeparationComplete =
      (await hasObject(executor, 'table', 'settings')) &&
      (await hasRows(
        executor,
        "SELECT 1 FROM settings WHERE key='super_admin_separation_0017' LIMIT 1",
      ));
    const ownerDualPortalComplete =
      (await hasObject(executor, 'table', 'settings')) &&
      (await hasRows(
        executor,
        "SELECT 1 FROM settings WHERE key='owner_dual_portal_sessions_0018' LIMIT 1",
      ));

    const pending = [];
    for (const migration of [...migrations, ...supplementalMigrations]) {
      for (const statement of migration.statements) {
        if (migration.name === '0018_owner_dual_portal_sessions.sql' && ownerDualPortalComplete)
          continue;
        if (
          migration.name === '0017_super_admin_institutional_separation.sql' &&
          superAdminSeparationComplete
        )
          continue;
        if (foundationBackfillComplete && multiRoleFoundationBackfillStatements.includes(statement))
          continue;

        const create = statement.match(
          /^\s*CREATE\s+(?:UNIQUE\s+)?(TABLE|INDEX|TRIGGER)\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"]?([A-Za-z0-9_]+)[`"]?/i,
        );
        if (create) {
          if (create[1].toLowerCase() === 'index' && create[2] === 'subjects_code_unique') continue;
          if (!(await hasObject(executor, create[1].toLowerCase(), create[2])))
            pending.push(statement);
          continue;
        }

        const drop = statement.match(/^\s*DROP\s+INDEX\s+IF\s+EXISTS\s+[`"]?([A-Za-z0-9_]+)[`"]?/i);
        if (drop) {
          if (await hasObject(executor, 'index', drop[1])) pending.push(statement);
          continue;
        }

        const alter = statement.match(
          /^\s*ALTER\s+TABLE\s+[`"]?([A-Za-z0-9_]+)[`"]?\s+ADD\s+(?:COLUMN\s+)?[`"]?([A-Za-z0-9_]+)[`"]?/i,
        );
        if (alter) {
          if (!(await hasColumn(executor, alter[1], alter[2]))) pending.push(statement);
          continue;
        }

        pending.push(statement);
      }
    }

    const extraColumns = [
      ['files', 'storageProvider', "text NOT NULL DEFAULT 'legacy'"],
      ['files', 'storageKey', 'text'],
      ['files', 'checksum', 'text'],
      ['quizzes', 'fileId', 'text'],
      ['users', 'programId', 'text'],
      ['users', 'sessionId', 'text'],
    ];
    const missingColumns = [];
    for (const [table, column, definition] of extraColumns) {
      if (!(await hasColumn(executor, table, column)))
        missingColumns.push([table, column, definition]);
    }

    const hasUsers = await hasObject(executor, 'table', 'users');
    const hasSettings = await hasObject(executor, 'table', 'settings');
    const userCount = hasUsers
      ? Number((await query(executor, 'SELECT COUNT(*) AS count FROM users')).rows[0].count)
      : 0;
    const retireStaff =
      hasUsers && (await hasRows(executor, "SELECT 1 FROM users WHERE role='STAFF' LIMIT 1"));
    const administratorGuardSql = `
      CREATE TRIGGER keep_last_administrator
      BEFORE UPDATE OF role, active ON users
      WHEN OLD.role IN ('ADMIN', 'SUPER_ADMIN')
        AND OLD.active = 1
        AND OLD.demo = 0
        AND (NEW.role NOT IN ('ADMIN', 'SUPER_ADMIN') OR NEW.active != 1)
        AND NOT EXISTS (
          SELECT 1
          FROM users
          WHERE id != OLD.id
            AND role IN ('ADMIN', 'SUPER_ADMIN')
            AND active = 1
            AND demo = 0
        )
      BEGIN
        SELECT RAISE(ABORT, 'Keep at least one active administrator.');
      END;
    `;
    const administratorGuard = await query(
      executor,
      "SELECT sql FROM sqlite_master WHERE type='trigger' AND name='keep_last_administrator'",
    );
    const guardSql = String(administratorGuard.rows[0]?.sql ?? '').replace(/\s+/g, '');
    const needsAdministratorGuard =
      !guardSql.includes("'ADMIN','SUPER_ADMIN'") &&
      !guardSql.includes("'ADMIN', 'SUPER_ADMIN'");
    const needsPrivateFileTables =
      !(await hasObject(executor, 'table', 'privateFileObjects')) ||
      !(await hasObject(executor, 'table', 'blobMetadata'));
    const needsOwnerNormalization =
      hasUsers &&
      hasSettings &&
      (await hasRows(
        executor,
        "SELECT 1 FROM users WHERE role='ADMIN' AND id=(SELECT value FROM settings WHERE key='owner') LIMIT 1",
      ));
    const needsAcademicBackfill =
      hasUsers &&
      (await hasColumn(executor, 'users', 'programId')) &&
      (await hasColumn(executor, 'users', 'sessionId')) &&
      (await hasRows(
        executor,
        'SELECT 1 FROM users WHERE batchId IS NOT NULL AND (programId IS NULL OR sessionId IS NULL) LIMIT 1',
      ));
    const needsStorageKeyBackfill =
      (await hasColumn(executor, 'files', 'storageKey')) &&
      (await hasRows(executor, 'SELECT 1 FROM files WHERE storageKey IS NULL LIMIT 1'));

    const needsUpdate =
      pending.length > 0 ||
      missingColumns.length > 0 ||
      retireStaff ||
      needsAdministratorGuard ||
      needsPrivateFileTables ||
      needsOwnerNormalization ||
      needsAcademicBackfill ||
      needsStorageKeyBackfill;

    return {
      pending,
      missingColumns,
      userCount,
      retireStaff,
      needsAdministratorGuard,
      administratorGuardSql,
      needsPrivateFileTables,
      needsOwnerNormalization,
      needsAcademicBackfill,
      needsStorageKeyBackfill,
      needsUpdate,
    };
  }

  async function createLocalSnapshot(userCount) {
    if (!userCount || !url.startsWith('file:')) return;
    const rawPath = decodeURIComponent(url.slice(5).split('?')[0]);
    const sourcePath = resolve(process.cwd(), rawPath);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    await query(client, 'VACUUM INTO ?', [`${sourcePath}.before-schema-update-${stamp}.bak`]);
    console.log('Created a private SQLite snapshot before schema updates.');
  }

  try {
    const initialPlan = await migrationPlan(client);

    if (initialPlan.needsUpdate && !url.startsWith('file:') && !remoteBackupConfirmed) {
      throw new Error(
        'The remote Turso database needs changes. Create and verify a provider snapshot, then re-run npm run db:migrate -- --remote-backup-confirmed.',
      );
    }

    if (initialPlan.needsUpdate) await createLocalSnapshot(initialPlan.userCount);

    const transaction = await client.transaction('write');
    try {
      // Rebuild the plan after acquiring the write lock. This prevents two
      // concurrent migration processes from applying the same statements.
      const plan = await migrationPlan(transaction);
      if (plan.needsUpdate && !url.startsWith('file:') && !remoteBackupConfirmed) {
        throw new Error(
          'The remote schema changed while waiting for the migration lock. Verify a provider snapshot and re-run with --remote-backup-confirmed.',
        );
      }

      for (const statement of plan.pending) await query(transaction, statement);

      if (plan.retireStaff) {
        await transaction.batch([
          {
            sql: "DELETE FROM loginSessions WHERE userId IN (SELECT id FROM users WHERE role='STAFF')",
            args: [],
          },
          {
            sql: "UPDATE users SET role='RETIRED',active=0,permissions='{}' WHERE role='STAFF'",
            args: [],
          },
        ]);
      }

      for (const [table, column, definition] of plan.missingColumns) {
        if (!(await hasColumn(transaction, table, column))) {
          await query(transaction, `ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition}`);
        }
      }

      if (plan.needsAdministratorGuard) {
        await query(transaction, 'DROP TRIGGER IF EXISTS keep_last_administrator');
        await query(transaction, plan.administratorGuardSql);
      }

      await query(
        transaction,
        "UPDATE users SET role='SUPER_ADMIN' WHERE id=(SELECT value FROM settings WHERE key='owner') AND role='ADMIN'",
      );
      await query(
        transaction,
        `
          UPDATE users
          SET
            programId = COALESCE(
              programId,
              (SELECT programId FROM batches WHERE id = users.batchId)
            ),
            sessionId = COALESCE(
              sessionId,
              (SELECT sessionId FROM batches WHERE id = users.batchId)
            )
          WHERE batchId IS NOT NULL
            AND (programId IS NULL OR sessionId IS NULL)
        `,
      );
      await query(transaction, 'UPDATE files SET storageKey=id WHERE storageKey IS NULL');
      await query(
        transaction,
        "CREATE TABLE IF NOT EXISTS privateFileObjects (key text PRIMARY KEY, contents blob NOT NULL, metadata text NOT NULL DEFAULT '{}')",
      );
      await query(
        transaction,
        'CREATE TABLE IF NOT EXISTS blobMetadata (key text PRIMARY KEY, metadata text NOT NULL)',
      );

      const finalTables = await query(
        transaction,
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
      );
      for (const table of ['users', 'credentials', 'attendance', 'files', 'settings']) {
        if (!finalTables.rows.some((row) => row.name === table)) {
          throw new Error(`Schema check failed: required table ${table} is missing.`);
        }
      }

      await transaction.commit();
      console.log(
        `SQLite schema is ready. Tables: ${finalTables.rows.length}; accounts preserved: ${initialPlan.userCount}. No rows were copied, reset, or seeded.`,
      );
    } catch (error) {
      try {
        await transaction.rollback();
      } catch {
        // Keep the original migration error if the transaction has already closed.
      }
      throw error;
    }
  } catch (error) {
    console.error(
      'SQLite schema migration failed:',
      error instanceof Error ? error.message : 'Unknown migration error.',
    );
    process.exitCode = 1;
  } finally {
    client.close();
  }
}
