import { documentAccept } from './file-types';
export type Field = {
  key: string;
  label: string;
  type?: string;
  options?: string[];
  ref?: string;
  required?: boolean;
  help?: string;
  accept?: string;
};
const f = (key: string, label: string, type = 'text', extra: Partial<Field> = {}): Field => ({
  key,
  label,
  type,
  required: true,
  ...extra,
});
const ref = (key: string, label: string, table: string, optional = false) =>
  f(key, label, 'select', { ref: table, required: !optional });
const active = f('active', 'Active account / record', 'checkbox', { required: false });
const offering = ref('offeringId', 'Subject & class', 'offerings');
const student = ref('studentId', 'Student', 'students');
const published = f('published', 'Published and visible to students', 'checkbox', {
  required: false,
});
export const forms: Record<string, Field[]> = {
  users: [
    f('name', 'Full name'),
    f('username', 'Username'),
    f('password', 'Password / administrator reset', 'password', {
      required: false,
      help: '10–128 characters. Required for new accounts; leave blank when editing to keep the current password.',
    }),
    f('email', 'Email', 'email', { required: false }),
    f('role', 'Role', 'select', {
      options: [
        'STUDENT',
        'TEACHER',
        'HOD',
        'PRINCIPAL',
        'DIRECTOR',
        'ADMIN',
        'SUPER_ADMIN',
        'TREASURER',
        'EXAMINATION_CONTROLLER',
        'REGISTRAR',
      ],
    }),
    f('employmentType', 'Teacher appointment', 'select', { options: ['Visiting', 'Permanent'] }),
    ref('departmentId', 'Department', 'departments', true),
    ref('programId', 'Program', 'programs', true),
    ref('sessionId', 'Academic session', 'sessions', true),
    ref('batchId', 'Student batch', 'batches', true),
    f('identifier', 'Student / employee ID', 'text', { required: false }),
    f('semester', 'Semester', 'number', { required: false }),
    f('phone', 'Phone', 'tel', { required: false }),
    active,
  ],
  departments: [f('name', 'Department name'), f('code', 'Department code'), active],
  programs: [f('name', 'Program name'), ref('departmentId', 'Department', 'departments'), active],
  sessions: [f('name', 'Session (e.g. 2026–2030)'), active],
  batches: [
    f('name', 'Batch name'),
    ref('departmentId', 'Department', 'departments'),
    ref('programId', 'Program', 'programs'),
    ref('sessionId', 'Session', 'sessions'),
    f('semester', 'Semester', 'number'),
    active,
  ],
  subjects: [
    f('name', 'Subject name'),
    f('code', 'Subject code', 'text', {
      help: 'Subject codes can be reused for subjects with different names.',
    }),
    f('subjectType', 'Subject type', 'select', { options: ['Theory', 'Lab'] }),
    f('hasLab', 'Includes 20-mark lab component', 'checkbox', { required: false }),
    ref('departmentId', 'Department', 'departments'),
    f('programIds', 'Assigned programs', 'multi-select', {
      ref: 'programs',
      help: 'Choose every program that uses this subject.',
    }),
    f('sessionAssignments', 'Program sessions', 'multi-select', {
      required: false,
      help: 'Choose only sessions offered by the selected programs.',
    }),
    f('credits', 'Credit hours', 'number'),
    active,
  ],
  offerings: [
    ref('subjectId', 'Subject', 'subjects'),
    ref('batchId', 'Batch', 'batches'),
    ref('teacherId', 'Assigned teacher', 'teachers'),
    ref('coTeacherId', 'Second teacher (optional)', 'teachers', true),
    active,
  ],
  enrollments: [student, offering, active],
  hodScopes: [
    ref('userId', 'Head of department', 'hods'),
    ref('batchId', 'Allowed batch', 'batches'),
  ],
  timetable: [
    offering,
    f('day', 'Day', 'select', {
      options: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    }),
    f('startTime', 'Start time', 'time'),
    f('endTime', 'End time', 'time'),
    f('room', 'Room / lab'),
  ],
  attendance: [
    offering,
    student,
    f('date', 'Class date', 'date'),
    f('status', 'Attendance', 'select', { options: ['Present', 'Absent', 'Late'] }),
    f('reason', 'Correction reason', 'textarea', {
      required: false,
      help: 'Required when changing an existing attendance status.',
    }),
  ],
  assignments: [
    offering,
    f('title', 'Assignment title'),
    f('instructions', 'Instructions', 'textarea'),
    f('dueDate', 'Due date & time', 'datetime-local'),
    f('maxMarks', 'Maximum marks', 'number'),
    published,
    f('fileId', 'Attachment (PDF, Office, CSV or ZIP)', 'file', {
      required: false,
      help: 'Choose or replace an attachment. Maximum 4 MB.',
      accept: documentAccept,
    }),
  ],
  quizzes: [
    offering,
    f('title', 'Topic / quiz preparation title'),
    f('topic', 'Topic to review or instructions', 'textarea'),
    f('fileId', 'Related study file (PDF, Office, CSV or ZIP)', 'file', {
      required: false,
      help: 'Choose or replace a study resource. Maximum 4 MB.',
      accept: documentAccept,
    }),
    published,
  ],
  results: [
    offering,
    student,
    f('correctionReason', 'Reason for correcting a published result', 'textarea', {
      required: false,
    }),
    f('title', 'Assessment name'),
    f('marks', 'Marks obtained', 'number'),
    f('maxMarks', 'Maximum marks', 'number'),
    published,
    f('feedback', 'Feedback', 'textarea', { required: false }),
  ],
  announcements: [
    f('title', 'Announcement title'),
    f('body', 'Message', 'textarea'),
    ref('departmentId', 'Department audience', 'departments', true),
    ref('batchId', 'Batch audience', 'batches', true),
    ref('offeringId', 'Subject audience', 'offerings', true),
    f('targetRole', 'Role audience', 'select', {
      options: [
        'STUDENT',
        'TEACHER',
        'HOD',
        'PRINCIPAL',
        'ADMIN',
        'TREASURER',
        'EXAMINATION_CONTROLLER',
        'REGISTRAR',
      ],
      required: false,
      help: 'Audience filters combine. Leave blank for all allowed recipients.',
    }),
  ],
  materials: [
    offering,
    f('title', 'Resource title'),
    f('resourceType', 'Resource category', 'select', {
      options: ['Slides', 'Document', 'Image', 'Book', 'ZIP'],
    }),
    f('kind', 'Resource type', 'select', {
      options: ['Link', 'Video', 'Document', 'Course outline'],
    }),
    f('url', 'Resource URL (HTTPS)', 'url', { required: false }),
    f('fileId', 'Upload resource', 'file', {
      required: false,
      help: 'Slides, documents, images and ZIP files: maximum 4 MB. Books: maximum 25 MB.',
      accept: documentAccept,
    }),
  ],
};
export const titles: Record<string, string> = {
  users: 'User management',
  departments: 'Departments',
  programs: 'Programs',
  sessions: 'Academic sessions',
  batches: 'Batches & semesters',
  subjects: 'Subject catalogue',
  offerings: 'Teaching assignments',
  enrollments: 'Student enrollments',
  hodScopes: 'HOD access scopes',
  timetable: 'Timetable',
  attendance: 'Attendance',
  assignments: 'Assignments',
  quizzes: 'Quizzes',
  results: 'Results',
  announcements: 'Announcements',
  materials: 'Learning materials',
  audit: 'Activity log',
};
export const columns: Record<string, string[]> = {
  users: [
    'name',
    'role',
    'employmentType',
    'identifier',
    'departmentId',
    'programId',
    'sessionId',
    'batchId',
    'active',
  ],
  departments: ['name', 'code', 'active'],
  programs: ['name', 'departmentId', 'active'],
  sessions: ['name', 'active'],
  batches: ['name', 'programId', 'sessionId', 'semester', 'active'],
  subjects: [
    'name',
    'code',
    'subjectType',
    'hasLab',
    'departmentId',
    'programIds',
    'sessionIds',
    'credits',
    'active',
  ],
  offerings: ['subjectId', 'batchId', 'teacherId', 'coTeacherId', 'lectureTime', 'active'],
  enrollments: ['studentId', 'offeringId', 'active'],
  hodScopes: ['userId', 'batchId'],
  timetable: ['day', 'startTime', 'endTime', 'offeringId', 'room', 'updatedBy'],
  attendance: ['date', 'studentId', 'offeringId', 'status', 'recordedBy'],
  assignments: ['title', 'offeringId', 'dueDate', 'published', 'updatedBy'],
  quizzes: ['title', 'offeringId', 'duration', 'published', 'updatedBy'],
  results: ['studentId', 'offeringId', 'title', 'marks', 'maxMarks', 'published', 'updatedBy'],
  announcements: ['title', 'departmentId', 'createdAt'],
  materials: ['title', 'offeringId', 'resourceType', 'kind', 'updatedBy'],
  audit: ['createdAt', 'actorId', 'action', 'entity', 'recordId', 'detail'],
};
