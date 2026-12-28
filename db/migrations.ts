// Bundled immutable SQL migrations; safe to import in serverless functions.
export const supplementalMigrations = [
  {
    name: '0009_attendance_password.sql',
    statements: [
      'ALTER TABLE attendance ADD COLUMN remarks text',
      'ALTER TABLE users ADD COLUMN passwordPolicyVersion integer NOT NULL DEFAULT 0',
    ],
  },
  {
    name: '0008_management_personal.sql',
    statements: [
      'ALTER TABLE users ADD COLUMN passwordChangeRequired integer NOT NULL DEFAULT 0',
      'CREATE TABLE personalEntries (id text PRIMARY KEY NOT NULL,userId text NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind text NOT NULL,title text NOT NULL,body text NOT NULL,dueDate text,status text NOT NULL,createdAt text NOT NULL,updatedAt text NOT NULL)',
      'CREATE INDEX personal_entries_owner ON personalEntries(userId)',
      'CREATE TABLE coursePolicies (id text PRIMARY KEY NOT NULL,offeringId text NOT NULL UNIQUE REFERENCES offerings(id) ON DELETE CASCADE,policy text NOT NULL,updatedBy text NOT NULL,updatedAt text NOT NULL)',
      'CREATE TABLE managementRecords (id text PRIMARY KEY NOT NULL,kind text NOT NULL,title text NOT NULL,body text NOT NULL,status text NOT NULL,amount real,eventDate text,createdBy text NOT NULL,createdAt text NOT NULL,updatedAt text NOT NULL)',
    ],
  },
  {
    name: '0007_teacher_qualifications.sql',
    statements: ['ALTER TABLE users ADD COLUMN qualifications text'],
  },
  {
    name: '0006_faculty_tasks.sql',
    statements: [
      "ALTER TABLE users ADD COLUMN responsibilities text NOT NULL DEFAULT '[]'",
      'ALTER TABLE loginSessions ADD COLUMN remindersSeen integer NOT NULL DEFAULT 0',
      "CREATE TABLE facultyTasks (id text PRIMARY KEY NOT NULL,userId text NOT NULL REFERENCES users(id),departmentId text NOT NULL REFERENCES departments(id),assignedBy text NOT NULL REFERENCES users(id),title text NOT NULL,instructions text NOT NULL,dueAt text NOT NULL,createdAt text NOT NULL,status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Submitted','Cancelled')),submittedAt text,response text,fileId text REFERENCES files(id))",
      'CREATE INDEX faculty_tasks_recipient ON facultyTasks(userId,status)',
    ],
  },
  {
    name: '0005_teacher_employment.sql',
    statements: [
      "ALTER TABLE users ADD COLUMN employmentType text CHECK (employmentType IS NULL OR employmentType IN ('Visiting','Permanent'))",
    ],
  },
  {
    name: '0003_timetable_files.sql',
    statements: [
      'DROP INDEX IF EXISTS `subjects_code_unique`',
      'CREATE TABLE `timetableFiles` (`id` text PRIMARY KEY NOT NULL, `batchId` text NOT NULL, `fileId` text NOT NULL, `mime` text NOT NULL, `createdAt` text NOT NULL, FOREIGN KEY (`batchId`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE no action, FOREIGN KEY (`fileId`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action)',
      'CREATE UNIQUE INDEX `timetable_file_batch_unique` ON `timetableFiles` (`batchId`)',
    ],
  },
  {
    name: '0004_department_academics.sql',
    statements: [
      'ALTER TABLE `quizzes` ADD COLUMN `topic` text',
      'CREATE TABLE `resultFiles` (`id` text PRIMARY KEY NOT NULL, `offeringId` text NOT NULL, `fileId` text NOT NULL, `createdAt` text NOT NULL, FOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action, FOREIGN KEY (`fileId`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action)',
      'CREATE UNIQUE INDEX `result_file_offering_unique` ON `resultFiles` (`offeringId`)',
      'CREATE TABLE `assessmentPolicies` (`id` text PRIMARY KEY NOT NULL, `departmentId` text NOT NULL, `fileId` text NOT NULL, `createdAt` text NOT NULL, FOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action, FOREIGN KEY (`fileId`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action)',
      'CREATE UNIQUE INDEX `assessment_policy_department_unique` ON `assessmentPolicies` (`departmentId`)',
    ],
  },
];

// Initial multi-role foundation backfill. Keep this marker-gated because the
// legacy migration runner intentionally rechecks non-DDL statements at startup.
export const multiRoleFoundationBackfillStatements = [
  `INSERT INTO userRoles (userId, role, active, grantedBy, grantedAt, revokedAt)
   SELECT u.id,
          CASE WHEN u.id=(SELECT value FROM settings WHERE key='owner') THEN 'STUDENT' ELSE u.role END,
          u.active, NULL, u.createdAt, NULL
   FROM users u
   WHERE u.role IN ('STUDENT','TEACHER','HOD','PRINCIPAL','DIRECTOR','ADMIN','SUPER_ADMIN','EXAMINATION_CONTROLLER','REGISTRAR')
     AND NOT EXISTS (SELECT 1 FROM settings WHERE key='multi_role_foundation_backfill_0016')
   ON CONFLICT(userId, role) DO NOTHING`,
  `INSERT INTO studentProfiles (userId, departmentId, programId, sessionId, batchId, studentIdentifier)
   SELECT u.id,
          CASE WHEN EXISTS (SELECT 1 FROM departments d WHERE d.id=u.departmentId) THEN u.departmentId ELSE NULL END,
          CASE WHEN EXISTS (SELECT 1 FROM programs p WHERE p.id=COALESCE(u.programId,(SELECT b.programId FROM batches b WHERE b.id=u.batchId))) THEN COALESCE(u.programId,(SELECT b.programId FROM batches b WHERE b.id=u.batchId)) ELSE NULL END,
          CASE WHEN EXISTS (SELECT 1 FROM sessions s WHERE s.id=COALESCE(u.sessionId,(SELECT b.sessionId FROM batches b WHERE b.id=u.batchId))) THEN COALESCE(u.sessionId,(SELECT b.sessionId FROM batches b WHERE b.id=u.batchId)) ELSE NULL END,
          CASE WHEN EXISTS (SELECT 1 FROM batches b WHERE b.id=u.batchId) THEN u.batchId ELSE NULL END,
          u.identifier
   FROM users u JOIN userRoles r ON r.userId=u.id AND r.role='STUDENT'
   WHERE NOT EXISTS (SELECT 1 FROM settings WHERE key='multi_role_foundation_backfill_0016')
   ON CONFLICT(userId) DO NOTHING`,
  `INSERT INTO teacherProfiles (userId, departmentId, teacherIdentifier, employmentType, qualifications, responsibilities)
   SELECT u.id,
          CASE WHEN EXISTS (SELECT 1 FROM departments d WHERE d.id=u.departmentId) THEN u.departmentId ELSE NULL END,
          u.identifier, u.employmentType, u.qualifications, u.responsibilities
   FROM users u JOIN userRoles r ON r.userId=u.id AND r.role='TEACHER'
   WHERE NOT EXISTS (SELECT 1 FROM settings WHERE key='multi_role_foundation_backfill_0016')
   ON CONFLICT(userId) DO NOTHING`,
  `INSERT INTO hodDepartmentScopes (userId, departmentId)
   SELECT u.id, u.departmentId FROM users u JOIN userRoles r ON r.userId=u.id AND r.role='HOD'
   WHERE u.departmentId IS NOT NULL
     AND EXISTS (SELECT 1 FROM departments d WHERE d.id=u.departmentId)
     AND NOT EXISTS (SELECT 1 FROM settings WHERE key='multi_role_foundation_backfill_0016')
   ON CONFLICT(userId, departmentId) DO NOTHING`,
  `INSERT INTO adminRoleScopes (userId, role, scopeType, departmentId)
   SELECT u.id, r.role, 'institution', NULL
   FROM users u JOIN userRoles r ON r.userId=u.id AND r.role IN ('ADMIN','SUPER_ADMIN')
   WHERE NOT EXISTS (SELECT 1 FROM settings WHERE key='multi_role_foundation_backfill_0016')
   ON CONFLICT(userId, role) DO NOTHING`,
  `UPDATE loginSessions SET activeRole=(SELECT r.role FROM users u JOIN userRoles r ON r.userId=u.id AND r.role=u.role AND r.active=1 WHERE u.id=loginSessions.userId)
   WHERE activeRole IS NULL`,
  `INSERT INTO settings (key, value) VALUES ('multi_role_foundation_backfill_0016', 'complete')
   ON CONFLICT(key) DO UPDATE SET value='complete'`,
];

const multiRoleMigration = {
  name: '0016_multi_role_foundation.sql',
  statements: [
    `CREATE TABLE "userRoles" (
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "role" TEXT NOT NULL CHECK ("role" IN ('STUDENT','TEACHER','HOD','PRINCIPAL','DIRECTOR','ADMIN','SUPER_ADMIN','EXAMINATION_CONTROLLER','REGISTRAR')),
      "active" INTEGER NOT NULL DEFAULT 1 CHECK ("active" IN (0,1)),
      "grantedBy" TEXT,
      "grantedAt" TEXT NOT NULL,
      "revokedAt" TEXT,
      PRIMARY KEY ("userId", "role")
    )`,
    'CREATE INDEX "user_roles_active_lookup" ON userRoles(role, active, userId)',
    `CREATE TRIGGER "user_roles_treasurer_guard" BEFORE INSERT ON "userRoles"
     WHEN NEW.role='TREASURER'
     BEGIN
       SELECT RAISE(ABORT,'Treasurer is managed by its separate portal.');
     END`,
    `CREATE TRIGGER "user_roles_combination_insert_guard" BEFORE INSERT ON "userRoles"
     WHEN NEW.active=1 AND (
       (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role))>2
       OR (
         (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role))=2
         AND NOT (
           ((SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='ADMIN')=1
            AND (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='STUDENT')=1)
           OR ((SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='TEACHER')=1
            AND (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='STUDENT')=1)
           OR ((SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='HOD')=1
            AND (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='TEACHER')=1)
         )
       )
     )
     BEGIN
       SELECT RAISE(ABORT,'Unapproved role combination.');
     END`,
    `CREATE TRIGGER "user_roles_role_change_guard" BEFORE UPDATE OF role ON "userRoles"
     WHEN OLD.role<>NEW.role
     BEGIN
       SELECT RAISE(ABORT,'Role membership keys cannot be changed; revoke and create a membership instead.');
     END`,
    `CREATE TRIGGER "user_roles_combination_update_guard" BEFORE UPDATE OF active ON "userRoles"
     WHEN NEW.active=1 AND (
       (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role))>2
       OR (
         (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role))=2
         AND NOT (
           ((SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='ADMIN')=1
            AND (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='STUDENT')=1)
           OR ((SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='TEACHER')=1
            AND (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='STUDENT')=1)
           OR ((SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='HOD')=1
            AND (SELECT COUNT(*) FROM (SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1 UNION SELECT NEW.role) WHERE role='TEACHER')=1)
         )
       )
     )
     BEGIN
       SELECT RAISE(ABORT,'Unapproved role combination.');
     END`,
    `CREATE TABLE "userRolePermissions" (
      "userId" TEXT NOT NULL,
      "role" TEXT NOT NULL,
      "permissionKey" TEXT NOT NULL,
      "allowed" INTEGER NOT NULL CHECK ("allowed" IN (0,1)),
      "updatedBy" TEXT REFERENCES users(id) ON DELETE SET NULL,
      "updatedAt" TEXT NOT NULL,
      PRIMARY KEY ("userId", "role", "permissionKey"),
      FOREIGN KEY ("userId", "role") REFERENCES userRoles(userId, role) ON DELETE CASCADE
    )`,
    'CREATE INDEX "user_role_permissions_role_lookup" ON userRolePermissions(role, userId)',
    `CREATE TABLE "studentProfiles" (
      "userId" TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "role" TEXT NOT NULL DEFAULT 'STUDENT' CHECK ("role"='STUDENT'),
      "departmentId" TEXT REFERENCES departments(id),
      "programId" TEXT REFERENCES programs(id),
      "sessionId" TEXT REFERENCES sessions(id),
      "batchId" TEXT REFERENCES batches(id),
      "studentIdentifier" TEXT,
      FOREIGN KEY ("userId", "role") REFERENCES userRoles(userId, role) ON DELETE CASCADE
    )`,
    `CREATE TABLE "teacherProfiles" (
      "userId" TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "role" TEXT NOT NULL DEFAULT 'TEACHER' CHECK ("role"='TEACHER'),
      "departmentId" TEXT REFERENCES departments(id),
      "teacherIdentifier" TEXT,
      "employmentType" TEXT,
      "qualifications" TEXT,
      "responsibilities" TEXT NOT NULL DEFAULT '[]',
      FOREIGN KEY ("userId", "role") REFERENCES userRoles(userId, role) ON DELETE CASCADE
    )`,
    `CREATE TABLE "hodDepartmentScopes" (
      "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "departmentId" TEXT NOT NULL REFERENCES departments(id),
      "role" TEXT NOT NULL DEFAULT 'HOD' CHECK ("role"='HOD'),
      PRIMARY KEY ("userId", "departmentId"),
      FOREIGN KEY ("userId", "role") REFERENCES userRoles(userId, role) ON DELETE CASCADE
    )`,
    'CREATE INDEX "hod_department_scope_lookup" ON hodDepartmentScopes(departmentId, userId)',
    `CREATE TABLE "adminRoleScopes" (
      "userId" TEXT NOT NULL,
      "role" TEXT NOT NULL CHECK ("role" IN ('ADMIN','SUPER_ADMIN')),
      "scopeType" TEXT NOT NULL CHECK ("scopeType" IN ('institution','department')),
      "departmentId" TEXT REFERENCES departments(id),
      PRIMARY KEY ("userId", "role"),
      CHECK (("scopeType"='institution' AND "departmentId" IS NULL) OR ("scopeType"='department' AND "departmentId" IS NOT NULL)),
      FOREIGN KEY ("userId", "role") REFERENCES userRoles(userId, role) ON DELETE CASCADE
    )`,
    'ALTER TABLE "loginSessions" ADD COLUMN "activeRole" TEXT',
    ...multiRoleFoundationBackfillStatements,
  ],
};
export const migrations = [
  {
    name: '0000_rainy_triathlon.sql',
    statements: [
      'CREATE TABLE `announcements` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`title` text NOT NULL,\n\t`body` text NOT NULL,\n\t`departmentId` text,\n\t`batchId` text,\n\t`offeringId` text,\n\t`targetRole` text,\n\t`authorId` text NOT NULL,\n\t`createdAt` text NOT NULL,\n\tFOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`batchId`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE TABLE `assignments` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`offeringId` text NOT NULL,\n\t`title` text NOT NULL,\n\t`instructions` text NOT NULL,\n\t`dueDate` text NOT NULL,\n\t`maxMarks` real NOT NULL,\n\t`allowLate` integer DEFAULT 0 NOT NULL,\n\t`published` integer DEFAULT 0 NOT NULL,\n\t`fileId` text,\n\tFOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action\n);',
      "CREATE TABLE `attempts` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`quizId` text NOT NULL,\n\t`studentId` text NOT NULL,\n\t`startedAt` text NOT NULL,\n\t`deadline` text NOT NULL,\n\t`submittedAt` text,\n\t`answers` text DEFAULT '{}' NOT NULL,\n\t`score` real,\n\tFOREIGN KEY (`quizId`) REFERENCES `quizzes`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`studentId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);",
      'CREATE UNIQUE INDEX `attempt_unique` ON `attempts` (`quizId`,`studentId`);',
      'CREATE TABLE `attendance` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`offeringId` text NOT NULL,\n\t`studentId` text NOT NULL,\n\t`date` text NOT NULL,\n\t`status` text NOT NULL,\n\t`reason` text,\n\t`recordedBy` text NOT NULL,\n\tFOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`studentId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`recordedBy`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `attendance_unique` ON `attendance` (`offeringId`,`studentId`,`date`);',
      'CREATE TABLE `audit` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`actorId` text NOT NULL,\n\t`action` text NOT NULL,\n\t`entity` text NOT NULL,\n\t`recordId` text,\n\t`detail` text,\n\t`createdAt` text NOT NULL\n);',
      'CREATE TABLE `batches` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`departmentId` text NOT NULL,\n\t`programId` text NOT NULL,\n\t`sessionId` text NOT NULL,\n\t`semester` integer NOT NULL,\n\t`active` integer DEFAULT 1 NOT NULL,\n\tFOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`programId`) REFERENCES `programs`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`sessionId`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `batches_name_unique` ON `batches` (`name`);',
      'CREATE TABLE `departments` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`code` text NOT NULL,\n\t`active` integer DEFAULT 1 NOT NULL\n);',
      'CREATE UNIQUE INDEX `departments_name_unique` ON `departments` (`name`);',
      'CREATE UNIQUE INDEX `departments_code_unique` ON `departments` (`code`);',
      'CREATE TABLE `enrollments` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`studentId` text NOT NULL,\n\t`offeringId` text NOT NULL,\n\t`active` integer DEFAULT 1 NOT NULL,\n\tFOREIGN KEY (`studentId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `enrollment_student_offering` ON `enrollments` (`studentId`,`offeringId`);',
      'CREATE TABLE `files` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`ownerId` text NOT NULL,\n\t`name` text NOT NULL,\n\t`mime` text NOT NULL,\n\t`size` integer NOT NULL,\n\t`purpose` text NOT NULL,\n\t`createdAt` text NOT NULL,\n\tFOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE TABLE `hodScopes` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`userId` text NOT NULL,\n\t`batchId` text NOT NULL,\n\tFOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`batchId`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `hod_scope_user_batch` ON `hodScopes` (`userId`,`batchId`);',
      'CREATE TABLE `materials` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`offeringId` text NOT NULL,\n\t`title` text NOT NULL,\n\t`kind` text NOT NULL,\n\t`url` text,\n\t`fileId` text,\n\tFOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE TABLE `offerings` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`subjectId` text NOT NULL,\n\t`batchId` text NOT NULL,\n\t`teacherId` text NOT NULL,\n\t`active` integer DEFAULT 1 NOT NULL,\n\tFOREIGN KEY (`subjectId`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`batchId`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`teacherId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `offering_class_subject` ON `offerings` (`subjectId`,`batchId`);',
      'CREATE TABLE `previews` (\n\t`authId` text PRIMARY KEY NOT NULL,\n\t`userId` text NOT NULL,\n\tFOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE TABLE `programs` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`departmentId` text NOT NULL,\n\t`active` integer DEFAULT 1 NOT NULL,\n\tFOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE TABLE `progress` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`materialId` text NOT NULL,\n\t`studentId` text NOT NULL,\n\t`completed` integer DEFAULT 0 NOT NULL,\n\tFOREIGN KEY (`materialId`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`studentId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `progress_unique` ON `progress` (`materialId`,`studentId`);',
      'CREATE TABLE `quizzes` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`offeringId` text NOT NULL,\n\t`title` text NOT NULL,\n\t`opensAt` text NOT NULL,\n\t`closesAt` text NOT NULL,\n\t`duration` integer NOT NULL,\n\t`questions` text NOT NULL,\n\t`published` integer DEFAULT 0 NOT NULL,\n\t`release` integer DEFAULT 0 NOT NULL,\n\tFOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE TABLE `results` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`offeringId` text NOT NULL,\n\t`studentId` text NOT NULL,\n\t`title` text NOT NULL,\n\t`marks` real NOT NULL,\n\t`maxMarks` real NOT NULL,\n\t`published` integer DEFAULT 0 NOT NULL,\n\t`feedback` text,\n\tFOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`studentId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `result_unique` ON `results` (`offeringId`,`studentId`,`title`);',
      'CREATE TABLE `sessions` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`active` integer DEFAULT 1 NOT NULL\n);',
      'CREATE UNIQUE INDEX `sessions_name_unique` ON `sessions` (`name`);',
      'CREATE TABLE `settings` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`value` text NOT NULL\n);',
      'CREATE TABLE `subjects` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`code` text NOT NULL,\n\t`departmentId` text NOT NULL,\n\t`credits` integer DEFAULT 3 NOT NULL,\n\t`active` integer DEFAULT 1 NOT NULL,\n\tFOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `subjects_code_unique` ON `subjects` (`code`);',
      'CREATE TABLE `submissions` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`assignmentId` text NOT NULL,\n\t`studentId` text NOT NULL,\n\t`content` text NOT NULL,\n\t`fileId` text,\n\t`submittedAt` text NOT NULL,\n\t`marks` real,\n\t`feedback` text,\n\tFOREIGN KEY (`assignmentId`) REFERENCES `assignments`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`studentId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `submission_unique` ON `submissions` (`assignmentId`,`studentId`);',
      "CREATE TABLE `tasks` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`userId` text NOT NULL,\n\t`title` text NOT NULL,\n\t`dueDate` text NOT NULL,\n\t`status` text DEFAULT 'Pending' NOT NULL,\n\t`notes` text,\n\tFOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);",
      'CREATE TABLE `timetable` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`offeringId` text NOT NULL,\n\t`day` text NOT NULL,\n\t`startTime` text NOT NULL,\n\t`endTime` text NOT NULL,\n\t`room` text NOT NULL,\n\tFOREIGN KEY (`offeringId`) REFERENCES `offerings`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE TABLE `users` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`username` text NOT NULL,\n\t`email` text,\n\t`role` text NOT NULL,\n\t`departmentId` text,\n\t`batchId` text,\n\t`identifier` text,\n\t`phone` text,\n\t`designation` text,\n\t`office` text,\n\t`schedule` text,\n\t`avatar` text,\n\t`active` integer DEFAULT 1 NOT NULL,\n\t`demo` integer DEFAULT 0 NOT NULL,\n\t`createdAt` text NOT NULL,\n\tFOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`batchId`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);',
      'CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);',
      'CREATE UNIQUE INDEX `users_identifier_unique` ON `users` (`identifier`);',
    ],
  },
  {
    name: '0001_far_freak.sql',
    statements: [
      'CREATE TABLE `credentials` (\n\t`userId` text PRIMARY KEY NOT NULL,\n\t`hash` text NOT NULL,\n\tFOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      'CREATE TABLE `loginLimits` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`count` integer NOT NULL,\n\t`expires` integer NOT NULL\n);',
      'CREATE TABLE `loginSessions` (\n\t`tokenHash` text PRIMARY KEY NOT NULL,\n\t`userId` text NOT NULL,\n\t`expires` integer NOT NULL,\n\tFOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);',
      "ALTER TABLE `users` ADD `permissions` text DEFAULT '{}' NOT NULL;",
    ],
  },
  {
    name: '0002_academic_integrity.sql',
    statements: [
      'CREATE INDEX `attendance_student_lookup` ON `attendance` (`studentId`, `offeringId`, `date`);',
      'CREATE INDEX `submission_student_lookup` ON `submissions` (`studentId`);',
      'CREATE INDEX `result_student_lookup` ON `results` (`studentId`, `published`);',
      'CREATE INDEX `session_expiry_lookup` ON `loginSessions` (`expires`);',
      'CREATE INDEX `audit_created_lookup` ON `audit` (`createdAt`);',
      "CREATE TRIGGER `keep_last_administrator` BEFORE UPDATE OF role,active ON users\nWHEN OLD.role IN ('ADMIN','SUPER_ADMIN') AND OLD.active=1 AND OLD.demo=0 AND (NEW.role NOT IN ('ADMIN','SUPER_ADMIN') OR NEW.active!=1)\nAND NOT EXISTS (SELECT 1 FROM users WHERE id!=OLD.id AND role IN ('ADMIN','SUPER_ADMIN') AND active=1 AND demo=0)\nBEGIN SELECT RAISE(ABORT,'Keep at least one active administrator.'); END;",
      "CREATE TRIGGER `timetable_insert_conflict` BEFORE INSERT ON timetable\nWHEN NEW.endTime<=NEW.startTime OR EXISTS (\n SELECT 1 FROM timetable t JOIN offerings oldO ON oldO.id=t.offeringId JOIN offerings newO ON newO.id=NEW.offeringId\n WHERE t.id!=NEW.id AND t.day=NEW.day AND t.startTime<NEW.endTime AND NEW.startTime<t.endTime\n AND (lower(trim(t.room))=lower(trim(NEW.room)) OR oldO.teacherId=newO.teacherId OR oldO.batchId=newO.batchId))\nBEGIN SELECT RAISE(ABORT,'Timetable conflict. Refresh and choose another slot.'); END;",
      "CREATE TRIGGER `timetable_update_conflict` BEFORE UPDATE ON timetable\nWHEN NEW.endTime<=NEW.startTime OR EXISTS (\n SELECT 1 FROM timetable t JOIN offerings oldO ON oldO.id=t.offeringId JOIN offerings newO ON newO.id=NEW.offeringId\n WHERE t.id!=NEW.id AND t.day=NEW.day AND t.startTime<NEW.endTime AND NEW.startTime<t.endTime\n AND (lower(trim(t.room))=lower(trim(NEW.room)) OR oldO.teacherId=newO.teacherId OR oldO.batchId=newO.batchId))\nBEGIN SELECT RAISE(ABORT,'Timetable conflict. Refresh and choose another slot.'); END;",
      "CREATE TRIGGER `teacher_reassignment_conflict` BEFORE UPDATE OF teacherId ON offerings\nWHEN NEW.teacherId!=OLD.teacherId AND EXISTS (\n SELECT 1 FROM timetable a JOIN timetable b ON a.day=b.day AND a.startTime<b.endTime AND b.startTime<a.endTime\n JOIN offerings other ON other.id=b.offeringId\n WHERE a.offeringId=OLD.id AND b.offeringId!=OLD.id AND other.teacherId=NEW.teacherId)\nBEGIN SELECT RAISE(ABORT,'Teacher reassignment creates a timetable conflict.'); END;",
      "CREATE TRIGGER `result_insert_range` BEFORE INSERT ON results WHEN NEW.maxMarks<=0 OR NEW.marks<0 OR NEW.marks>NEW.maxMarks\nBEGIN SELECT RAISE(ABORT,'Marks must be within the assessment range.'); END;",
      "CREATE TRIGGER `result_update_range` BEFORE UPDATE ON results WHEN NEW.maxMarks<=0 OR NEW.marks<0 OR NEW.marks>NEW.maxMarks\nBEGIN SELECT RAISE(ABORT,'Marks must be within the assessment range.'); END;",
      'CREATE INDEX `offering_teacher_lookup` ON `offerings` (`teacherId`);',
      'CREATE INDEX `batch_department_lookup` ON `batches` (`departmentId`);',
    ],
  },
  {
    name: '0003_vercel_blob_metadata.sql',
    statements: ['CREATE TABLE blobMetadata (key TEXT PRIMARY KEY, metadata TEXT NOT NULL)'],
  },
];

supplementalMigrations.push({
  name: '0010_portal_enhancements.sql',
  statements: [
    'ALTER TABLE "offerings" ADD COLUMN "coTeacherId" TEXT',
    'ALTER TABLE "users" ADD COLUMN "bio" TEXT',
    'ALTER TABLE "users" ADD COLUMN "profileLinks" TEXT',
    'ALTER TABLE "users" ADD COLUMN "profileNote" TEXT',
    'ALTER TABLE "assignments" ADD COLUMN "updatedBy" TEXT',
    'ALTER TABLE "quizzes" ADD COLUMN "updatedBy" TEXT',
    'ALTER TABLE "materials" ADD COLUMN "updatedBy" TEXT',
    'ALTER TABLE "results" ADD COLUMN "updatedBy" TEXT',
    'ALTER TABLE "timetable" ADD COLUMN "updatedBy" TEXT',
    'ALTER TABLE "submissions" ADD COLUMN "gradedBy" TEXT',
    'CREATE TABLE "scheduleEvents" ("id" TEXT PRIMARY KEY NOT NULL,"batchId" TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,"kind" TEXT NOT NULL,"title" TEXT NOT NULL,"day" TEXT NOT NULL,"startTime" TEXT NOT NULL,"endTime" TEXT NOT NULL,"room" TEXT,"updatedBy" TEXT NOT NULL)',
    'CREATE INDEX "offering_co_teacher_lookup" ON offerings(coTeacherId)',
  ],
});

supplementalMigrations.push({
  name: '0011_schedule_safeguards.sql',
  statements: [
    "CREATE TRIGGER timetable_co_teacher_insert BEFORE INSERT ON timetable WHEN EXISTS (SELECT 1 FROM timetable t JOIN offerings a ON a.id=t.offeringId JOIN offerings b ON b.id=NEW.offeringId WHERE t.id!=NEW.id AND t.day=NEW.day AND t.startTime<NEW.endTime AND NEW.startTime<t.endTime AND (a.coTeacherId=b.teacherId OR a.teacherId=b.coTeacherId OR a.coTeacherId=b.coTeacherId)) OR EXISTS (SELECT 1 FROM scheduleEvents e JOIN offerings o ON o.id=NEW.offeringId WHERE e.day=NEW.day AND e.startTime<NEW.endTime AND NEW.startTime<e.endTime AND (e.batchId=o.batchId OR (e.room IS NOT NULL AND lower(trim(e.room))=lower(trim(NEW.room))))) BEGIN SELECT RAISE(ABORT,'Timetable conflict. Refresh and choose another slot.'); END",
    "CREATE TRIGGER schedule_event_insert_conflict BEFORE INSERT ON scheduleEvents WHEN NEW.endTime<=NEW.startTime OR EXISTS (SELECT 1 FROM scheduleEvents e WHERE e.id!=NEW.id AND e.day=NEW.day AND e.startTime<NEW.endTime AND NEW.startTime<e.endTime AND (e.batchId=NEW.batchId OR (NEW.room IS NOT NULL AND lower(trim(e.room))=lower(trim(NEW.room))))) OR EXISTS (SELECT 1 FROM timetable t JOIN offerings o ON o.id=t.offeringId WHERE t.day=NEW.day AND t.startTime<NEW.endTime AND NEW.startTime<t.endTime AND (o.batchId=NEW.batchId OR (NEW.room IS NOT NULL AND lower(trim(t.room))=lower(trim(NEW.room))))) BEGIN SELECT RAISE(ABORT,'Timetable conflict. Refresh and choose another slot.'); END",
    "CREATE TRIGGER timetable_co_teacher_update BEFORE UPDATE ON timetable WHEN EXISTS (SELECT 1 FROM timetable t JOIN offerings a ON a.id=t.offeringId JOIN offerings b ON b.id=NEW.offeringId WHERE t.id!=NEW.id AND t.day=NEW.day AND t.startTime<NEW.endTime AND NEW.startTime<t.endTime AND (a.coTeacherId=b.teacherId OR a.teacherId=b.coTeacherId OR a.coTeacherId=b.coTeacherId)) OR EXISTS (SELECT 1 FROM scheduleEvents e JOIN offerings o ON o.id=NEW.offeringId WHERE e.day=NEW.day AND e.startTime<NEW.endTime AND NEW.startTime<e.endTime AND (e.batchId=o.batchId OR (e.room IS NOT NULL AND lower(trim(e.room))=lower(trim(NEW.room))))) BEGIN SELECT RAISE(ABORT,'Timetable conflict. Refresh and choose another slot.'); END",
    "CREATE TRIGGER schedule_event_update_conflict BEFORE UPDATE ON scheduleEvents WHEN NEW.endTime<=NEW.startTime OR EXISTS (SELECT 1 FROM scheduleEvents e WHERE e.id!=NEW.id AND e.day=NEW.day AND e.startTime<NEW.endTime AND NEW.startTime<e.endTime AND (e.batchId=NEW.batchId OR (NEW.room IS NOT NULL AND lower(trim(e.room))=lower(trim(NEW.room))))) OR EXISTS (SELECT 1 FROM timetable t JOIN offerings o ON o.id=t.offeringId WHERE t.day=NEW.day AND t.startTime<NEW.endTime AND NEW.startTime<t.endTime AND (o.batchId=NEW.batchId OR (NEW.room IS NOT NULL AND lower(trim(t.room))=lower(trim(NEW.room))))) BEGIN SELECT RAISE(ABORT,'Timetable conflict. Refresh and choose another slot.'); END",
    "CREATE TRIGGER co_teacher_reassignment_conflict BEFORE UPDATE OF teacherId,coTeacherId ON offerings WHEN EXISTS (SELECT 1 FROM timetable a JOIN timetable b ON a.day=b.day AND a.startTime<b.endTime AND b.startTime<a.endTime JOIN offerings other ON other.id=b.offeringId WHERE a.offeringId=OLD.id AND b.offeringId!=OLD.id AND (other.teacherId=NEW.teacherId OR other.coTeacherId=NEW.teacherId OR other.teacherId=NEW.coTeacherId OR other.coTeacherId=NEW.coTeacherId)) BEGIN SELECT RAISE(ABORT,'Teacher reassignment creates a timetable conflict.'); END",
  ],
});

supplementalMigrations.push({
  name: '0012_user_program.sql',
  statements: [
    'ALTER TABLE "users" ADD COLUMN "programId" TEXT',
    'ALTER TABLE "users" ADD COLUMN "sessionId" TEXT',
  ],
});

supplementalMigrations.push({
  name: '0013_subject_program_sessions.sql',
  statements: [
    'CREATE TABLE "subjectPrograms" ("id" TEXT PRIMARY KEY NOT NULL,"subjectId" TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,"programId" TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE)',
    'CREATE UNIQUE INDEX "subject_program_unique" ON "subjectPrograms" ("subjectId","programId")',
    'CREATE TABLE "subjectSessions" ("id" TEXT PRIMARY KEY NOT NULL,"subjectId" TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,"programId" TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,"sessionId" TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE)',
    'CREATE UNIQUE INDEX "subject_program_session_unique" ON "subjectSessions" ("subjectId","programId","sessionId")',
  ],
});

supplementalMigrations.push({
  name: '0014_subject_labs_resources.sql',
  statements: [
    `ALTER TABLE "subjects" ADD COLUMN "subjectType" TEXT NOT NULL DEFAULT 'Theory'`,
    'ALTER TABLE "subjects" ADD COLUMN "hasLab" INTEGER NOT NULL DEFAULT 0',
    `ALTER TABLE "materials" ADD COLUMN "resourceType" TEXT NOT NULL DEFAULT 'Document'`,
  ],
});

supplementalMigrations.push({
  name: '0015_discussion_board.sql',
  statements: [
    'CREATE TABLE "discussionThreads" ("id" TEXT PRIMARY KEY NOT NULL,"offeringId" TEXT NOT NULL REFERENCES offerings(id) ON DELETE CASCADE,"authorId" TEXT NOT NULL REFERENCES users(id),"title" TEXT NOT NULL,"body" TEXT NOT NULL,"pinned" INTEGER NOT NULL DEFAULT 0,"locked" INTEGER NOT NULL DEFAULT 0,"createdAt" TEXT NOT NULL,"updatedAt" TEXT NOT NULL)',
    'CREATE TABLE "discussionPosts" ("id" TEXT PRIMARY KEY NOT NULL,"threadId" TEXT NOT NULL REFERENCES discussionThreads(id) ON DELETE CASCADE,"authorId" TEXT NOT NULL REFERENCES users(id),"body" TEXT NOT NULL,"createdAt" TEXT NOT NULL)',
    'CREATE INDEX "discussion_threads_offering_recent" ON "discussionThreads" ("offeringId","updatedAt")',
    'CREATE INDEX "discussion_posts_thread_recent" ON "discussionPosts" ("threadId","createdAt")',
  ],
});

supplementalMigrations.push(multiRoleMigration);

supplementalMigrations.push({
  name: '0017_super_admin_institutional_separation.sql',
  statements: [
    'DROP TRIGGER IF EXISTS "user_roles_combination_insert_guard"',
    'DROP TRIGGER IF EXISTS "user_roles_combination_update_guard"',
    'DROP TRIGGER IF EXISTS "user_roles_treasurer_guard"',
    'DROP TRIGGER IF EXISTS "user_roles_super_admin_institution_guard"',
    'DROP TRIGGER IF EXISTS "user_roles_owner_institution_guard"',
    'CREATE TABLE IF NOT EXISTS "institutionalRoles" ("role" TEXT PRIMARY KEY, "active" INTEGER NOT NULL DEFAULT 1 CHECK ("active" IN (0,1)))',
    'CREATE TABLE IF NOT EXISTS "institutionalRoleCompatibility" ("roleA" TEXT NOT NULL, "roleB" TEXT NOT NULL, PRIMARY KEY ("roleA","roleB"), CHECK ("roleA"<"roleB"))',
    `INSERT INTO "institutionalRoles" ("role") VALUES
      ('STUDENT'),('TEACHER'),('HOD'),('PRINCIPAL'),('DIRECTOR'),('ADMIN'),
      ('EXAMINATION_CONTROLLER'),('REGISTRAR')
      ON CONFLICT("role") DO NOTHING`,
    `INSERT INTO "institutionalRoleCompatibility" ("roleA","roleB") VALUES
      ('ADMIN','STUDENT'),('ADMIN','TEACHER'),('ADMIN','HOD'),('ADMIN','PRINCIPAL'),('ADMIN','DIRECTOR'),
      ('STUDENT','TEACHER'),('HOD','TEACHER'),('HOD','STUDENT'),('HOD','PRINCIPAL'),
      ('PRINCIPAL','STUDENT'),('PRINCIPAL','TEACHER'),('DIRECTOR','PRINCIPAL'),('DIRECTOR','HOD'),
      ('ADMIN','EXAMINATION_CONTROLLER'),('EXAMINATION_CONTROLLER','PRINCIPAL'),
      ('ADMIN','REGISTRAR'),('PRINCIPAL','REGISTRAR')
      ON CONFLICT("roleA","roleB") DO NOTHING`,
    `DELETE FROM "userRoles" WHERE "role"='SUPER_ADMIN' OR "role"='TREASURER'`,
    `INSERT INTO "userRoles" ("userId","role","active","grantedBy","grantedAt","revokedAt")
     SELECT "value",'STUDENT',1,NULL,
            COALESCE((SELECT "createdAt" FROM "users" WHERE "id"=(SELECT "value" FROM "settings" WHERE "key"='owner')),(SELECT '1970-01-01')),
            NULL
     FROM "settings" WHERE "key"='owner'
     ON CONFLICT("userId","role") DO UPDATE SET "active"=1,"revokedAt"=NULL`,
    `INSERT INTO "studentProfiles" ("userId","departmentId","programId","sessionId","batchId","studentIdentifier")
     SELECT u.id,u.departmentId,u.programId,u.sessionId,u.batchId,u.identifier
     FROM users u
     JOIN settings s ON s.key='owner' AND s.value=u.id
     JOIN departments d ON d.id=u.departmentId
     JOIN programs p ON p.id=u.programId AND p.departmentId=u.departmentId
     JOIN sessions ss ON ss.id=u.sessionId
     JOIN batches b ON b.id=u.batchId AND b.departmentId=u.departmentId AND b.programId=u.programId AND b.sessionId=u.sessionId
     ON CONFLICT("userId") DO UPDATE SET "departmentId"=excluded."departmentId","programId"=excluded."programId","sessionId"=excluded."sessionId","batchId"=excluded."batchId","studentIdentifier"=excluded."studentIdentifier"`,
    `UPDATE "loginSessions" SET "activeRole"='STUDENT'
     WHERE "userId"=(SELECT "value" FROM "settings" WHERE "key"='owner')`,
    `CREATE TRIGGER "user_roles_super_admin_institution_guard" BEFORE INSERT ON "userRoles"
     WHEN NEW.role='SUPER_ADMIN' OR NEW.role='TREASURER'
     BEGIN SELECT RAISE(ABORT,'System roles cannot be institutional memberships.'); END`,
    `CREATE TRIGGER "user_roles_super_admin_institution_update_guard" BEFORE UPDATE ON "userRoles"
     WHEN NEW.role='SUPER_ADMIN' OR NEW.role='TREASURER'
     BEGIN SELECT RAISE(ABORT,'System roles cannot be institutional memberships.'); END`,
    `CREATE TRIGGER "user_roles_owner_institution_insert_guard" BEFORE INSERT ON "userRoles"
     WHEN NEW.userId=(SELECT value FROM settings WHERE key='owner') AND (NEW.role!='STUDENT' OR NEW.active!=1)
     BEGIN SELECT RAISE(ABORT,'The owner is limited to Student as its institutional role.'); END`,
    `CREATE TRIGGER "user_roles_owner_institution_update_guard" BEFORE UPDATE ON "userRoles"
     WHEN OLD.userId=(SELECT value FROM settings WHERE key='owner') AND (NEW.role!='STUDENT' OR NEW.active!=1)
     BEGIN SELECT RAISE(ABORT,'The owner Student membership cannot be revoked or changed.'); END`,
    `CREATE TRIGGER "user_roles_compatibility_insert_guard" BEFORE INSERT ON "userRoles"
     WHEN NEW.active=1 AND NEW.role NOT IN ('SUPER_ADMIN','TREASURER') AND EXISTS (
       SELECT 1 FROM (
         SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1
         UNION SELECT NEW.role
       ) a JOIN (
         SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1
         UNION SELECT NEW.role
       ) b ON a.role<b.role
       LEFT JOIN institutionalRoleCompatibility c ON c.roleA=a.role AND c.roleB=b.role
       WHERE c.roleA IS NULL
     )
     BEGIN SELECT RAISE(ABORT,'Unapproved institutional role combination.'); END`,
    `CREATE TRIGGER "user_roles_compatibility_update_guard" BEFORE UPDATE OF "active" ON "userRoles"
     WHEN NEW.active=1 AND NEW.role NOT IN ('SUPER_ADMIN','TREASURER') AND EXISTS (
       SELECT 1 FROM (
         SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1
         UNION SELECT NEW.role
       ) a JOIN (
         SELECT role FROM userRoles WHERE userId=NEW.userId AND active=1
         UNION SELECT NEW.role
       ) b ON a.role<b.role
       LEFT JOIN institutionalRoleCompatibility c ON c.roleA=a.role AND c.roleB=b.role
       WHERE c.roleA IS NULL
     )
     BEGIN SELECT RAISE(ABORT,'Unapproved institutional role combination.'); END`,
    `CREATE TRIGGER "login_sessions_active_role_insert_guard" BEFORE INSERT ON "loginSessions"
     WHEN NEW.activeRole IS NOT NULL AND NOT (
       (NEW.userId=(SELECT value FROM settings WHERE key='owner') AND NEW.activeRole='STUDENT')
       OR EXISTS (SELECT 1 FROM userRoles r WHERE r.userId=NEW.userId AND r.role=NEW.activeRole AND r.active=1)
     )
     BEGIN SELECT RAISE(ABORT,'Active role is not an active institutional membership.'); END`,
    `CREATE TRIGGER "login_sessions_active_role_update_guard" BEFORE UPDATE OF "activeRole" ON "loginSessions"
     WHEN NEW.activeRole IS NOT NULL AND NOT (
       (NEW.userId=(SELECT value FROM settings WHERE key='owner') AND NEW.activeRole='STUDENT')
       OR EXISTS (SELECT 1 FROM userRoles r WHERE r.userId=NEW.userId AND r.role=NEW.activeRole AND r.active=1)
     )
     BEGIN SELECT RAISE(ABORT,'Active role is not an active institutional membership.'); END`,
    `INSERT INTO "settings" ("key","value") VALUES ('super_admin_separation_0017','complete')
     ON CONFLICT("key") DO UPDATE SET "value"='complete'`,
  ],
});

supplementalMigrations.push({
  name: '0018_owner_dual_portal_sessions.sql',
  statements: [
    'DROP TRIGGER IF EXISTS "login_sessions_active_role_insert_guard"',
    'DROP TRIGGER IF EXISTS "login_sessions_active_role_update_guard"',
    `CREATE TRIGGER "login_sessions_active_role_insert_guard" BEFORE INSERT ON "loginSessions"
     WHEN NEW.activeRole IS NOT NULL AND NOT (
       (NEW.userId=(SELECT value FROM settings WHERE key='owner') AND NEW.activeRole IN ('SUPER_ADMIN','STUDENT'))
       OR EXISTS (SELECT 1 FROM userRoles r WHERE r.userId=NEW.userId AND r.role=NEW.activeRole AND r.active=1)
     )
     BEGIN SELECT RAISE(ABORT,'Active role is not an active institutional or system portal.'); END`,
    `CREATE TRIGGER "login_sessions_active_role_update_guard" BEFORE UPDATE OF "activeRole" ON "loginSessions"
     WHEN NEW.activeRole IS NOT NULL AND NOT (
       (NEW.userId=(SELECT value FROM settings WHERE key='owner') AND NEW.activeRole IN ('SUPER_ADMIN','STUDENT'))
       OR EXISTS (SELECT 1 FROM userRoles r WHERE r.userId=NEW.userId AND r.role=NEW.activeRole AND r.active=1)
     )
     BEGIN SELECT RAISE(ABORT,'Active role is not an active institutional or system portal.'); END`,
    `INSERT INTO "settings" ("key","value") VALUES ('owner_dual_portal_sessions_0018','complete')
     ON CONFLICT("key") DO UPDATE SET "value"='complete'`,
  ],
});
