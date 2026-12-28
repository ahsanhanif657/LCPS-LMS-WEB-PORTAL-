import { departmentAccess, permitted } from '@/security/privileges';
import { Row, tables } from './types';
import { stmt } from './service';
// Restrict high-volume academic records in SQL before loading them into memory.
export function dataQueries(user: Row) {
  const dept = departmentAccess(user);
  const broad =
    (user.role === 'SUPER_ADMIN' && user.systemPrincipal === true) ||
    ['ADMIN', 'PRINCIPAL', 'DIRECTOR'].includes(user.role) ||
    permitted(user, 'exams');
  const offeringSql = broad
    ? 'SELECT id FROM offerings'
    : dept
      ? 'SELECT o.id FROM offerings o JOIN batches b ON b.id=o.batchId WHERE b.departmentId=?'
      : user.role === 'TEACHER'
        ? 'SELECT id FROM offerings WHERE (teacherId=? OR coTeacherId=?)'
        : user.role === 'HOD'
          ? 'SELECT o.id FROM offerings o JOIN batches b ON b.id=o.batchId WHERE b.departmentId=?'
          : user.role === 'STUDENT'
            ? 'SELECT id FROM offerings WHERE batchId=? AND active=1 UNION SELECT offeringId FROM enrollments WHERE studentId=? AND active=1'
            : 'SELECT id FROM offerings WHERE 0';
  const values = broad
    ? []
    : dept
      ? [user.departmentId]
      : user.role === 'TEACHER'
        ? [user.id, user.id]
        : user.role === 'HOD'
          ? [user.departmentId]
          : user.role === 'STUDENT'
            ? [user.batchId, user.id]
            : [];
  const discussionOfferingSql =
    user.role === 'TEACHER'
      ? 'SELECT id FROM offerings WHERE teacherId=? OR coTeacherId=?'
      : user.role === 'STUDENT'
        ? 'SELECT id FROM offerings WHERE batchId=? AND active=1 UNION SELECT offeringId FROM enrollments WHERE studentId=? AND active=1'
        : user.role === 'HOD'
          ? 'SELECT o.id FROM offerings o JOIN batches b ON b.id=o.batchId WHERE b.departmentId=?'
          : offeringSql;
  const discussionValues =
    user.role === 'TEACHER'
      ? [user.id, user.id]
      : user.role === 'STUDENT'
        ? [user.batchId, user.id]
        : user.role === 'HOD'
          ? [user.departmentId]
          : values;
  return tables.map((table) => {
    if (table === 'offerings')
      return stmt(
        'SELECT o.*,(SELECT count(*) FROM enrollments e WHERE e.offeringId=o.id AND e.active=1) AS enrollmentCount FROM offerings o',
      );
    if (table === 'users')
      return stmt(
        'SELECT u.*,COALESCE(u.programId,b.programId) AS programId,COALESCE(u.sessionId,b.sessionId) AS sessionId FROM users u LEFT JOIN batches b ON b.id=u.batchId',
      );
    if (table === 'personalEntries')
      return stmt('SELECT * FROM personalEntries WHERE userId=?', [user.id]);
    if (table === 'managementRecords')
      return stmt(
        'SELECT * FROM managementRecords WHERE kind IN (?,?,?,?)',
        ['finance', 'exams', 'events', 'transport'].map((k) => (permitted(user, k) ? k : '')),
      );
    if (table === 'coursePolicies') return stmt('SELECT * FROM coursePolicies');
    if (table === 'materials') {
      const query = `SELECT m.*,
        COALESCE(
          (SELECT actorId FROM audit WHERE entity='materials' AND recordId=m.id AND action='create' ORDER BY createdAt LIMIT 1),
          f.ownerId,
          m.updatedBy
        ) AS uploadedBy
        FROM materials m LEFT JOIN files f ON f.id=m.fileId`;
      return stmt(
        ['TREASURER', 'REGISTRAR'].includes(user.role)
          ? `${query} WHERE m.kind='Course outline'`
          : query,
      );
    }
    if (table === 'audit')
      return stmt(
        user.role === 'SUPER_ADMIN' && user.systemPrincipal === true
          ? 'SELECT * FROM (SELECT * FROM audit ORDER BY createdAt DESC LIMIT 150) ORDER BY createdAt'
          : 'SELECT * FROM audit WHERE 0',
      );
    if (table === 'discussionThreads')
      return permitted(user, 'view_discussions')
        ? stmt(
            `SELECT * FROM discussionThreads WHERE offeringId IN (${discussionOfferingSql}) ORDER BY pinned DESC,updatedAt DESC`,
            discussionValues,
          )
        : stmt('SELECT * FROM discussionThreads WHERE 0');
    if (table === 'discussionPosts')
      return permitted(user, 'view_discussions')
        ? stmt(
            `SELECT * FROM discussionPosts WHERE threadId IN (SELECT id FROM discussionThreads WHERE offeringId IN (${discussionOfferingSql})) ORDER BY createdAt`,
            discussionValues,
          )
        : stmt('SELECT * FROM discussionPosts WHERE 0');
    if (broad) return stmt(`SELECT * FROM "${table}"`);
    if (table === 'facultyTasks')
      return stmt('SELECT * FROM facultyTasks WHERE userId=? OR (departmentId=? AND ?=1)', [
        user.id,
        user.departmentId,
        permitted(user, 'task_assign') ? 1 : 0,
      ]);
    if (table === 'timetableFiles') {
      if (dept)
        return stmt(
          'SELECT * FROM timetableFiles WHERE batchId IN (SELECT id FROM batches WHERE departmentId=?)',
          [user.departmentId],
        );
      if (user.role === 'STUDENT')
        return stmt('SELECT * FROM timetableFiles WHERE batchId=?', [user.batchId]);
      if (user.role === 'TEACHER')
        return stmt(
          'SELECT * FROM timetableFiles WHERE batchId IN (SELECT batchId FROM offerings WHERE (teacherId=? OR coTeacherId=?))',
          [user.id, user.id],
        );
      if (user.role === 'HOD')
        return stmt(
          'SELECT * FROM timetableFiles WHERE batchId IN (SELECT id FROM batches WHERE departmentId=?)',
          [user.departmentId],
        );
      return stmt('SELECT * FROM timetableFiles WHERE 0');
    }
    if (table === 'resultFiles')
      return stmt(`SELECT * FROM resultFiles WHERE offeringId IN (${offeringSql})`, values);
    if (table === 'assessmentPolicies') {
      if (['STUDENT', 'TEACHER', 'HOD'].includes(user.role))
        return stmt('SELECT * FROM assessmentPolicies WHERE departmentId=?', [user.departmentId]);
      return stmt('SELECT * FROM assessmentPolicies WHERE 0');
    }
    if (
      [
        'timetable',
        'attendance',
        'assignments',
        'quizzes',
        'results',
        'materials',
        'enrollments',
      ].includes(table)
    ) {
      let sql = `SELECT * FROM "${table}" WHERE offeringId IN (${offeringSql})`,
        params = [...values];
      if (user.role === 'STUDENT') {
        if (['attendance', 'results', 'enrollments'].includes(table)) {
          sql += ' AND studentId=?';
          params.push(user.id);
        }
        if (['assignments', 'quizzes', 'results'].includes(table)) sql += ' AND published=1';
      }
      return stmt(sql, params);
    }
    const relation =
      table === 'submissions'
        ? ['assignmentId', 'assignments']
        : table === 'attempts'
          ? ['quizId', 'quizzes']
          : table === 'progress'
            ? ['materialId', 'materials']
            : null;
    if (relation) {
      let sql = `SELECT * FROM "${table}" WHERE "${relation[0]}" IN (SELECT id FROM "${relation[1]}" WHERE offeringId IN (${offeringSql}))`,
        params = [...values];
      if (user.role === 'STUDENT') {
        sql += ' AND studentId=?';
        params.push(user.id);
      }
      return stmt(sql, params);
    }
    return stmt(`SELECT * FROM "${table}"`);
  });
}
