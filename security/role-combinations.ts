import { roles } from '@/lib/lms/types';

export const institutionalRoles = [
  'STUDENT',
  'TEACHER',
  'HOD',
  'PRINCIPAL',
  'DIRECTOR',
  'ADMIN',
  'EXAMINATION_CONTROLLER',
  'REGISTRAR',
] as const;

const institutionalRoleSet = new Set<string>(institutionalRoles);

// Compatibility policy is pairwise and version-controlled. New roles are not
// implicitly combinable: they require explicit entries here and in the
// corresponding SQLite policy migration.
const approvedPairs = [
  ['ADMIN', 'STUDENT'],
  ['ADMIN', 'TEACHER'],
  ['ADMIN', 'HOD'],
  ['ADMIN', 'PRINCIPAL'],
  ['ADMIN', 'DIRECTOR'],
  ['TEACHER', 'STUDENT'],
  ['HOD', 'TEACHER'],
  ['HOD', 'STUDENT'],
  ['HOD', 'PRINCIPAL'],
  ['HOD', 'ADMIN'],
  ['PRINCIPAL', 'STUDENT'],
  ['PRINCIPAL', 'TEACHER'],
  ['DIRECTOR', 'PRINCIPAL'],
  ['DIRECTOR', 'HOD'],
  ['EXAMINATION_CONTROLLER', 'ADMIN'],
  ['EXAMINATION_CONTROLLER', 'PRINCIPAL'],
  ['REGISTRAR', 'ADMIN'],
  ['REGISTRAR', 'PRINCIPAL'],
] as const;

const approvedPairSet = new Set(
  approvedPairs.map(([left, right]) => [...[left, right]].sort().join('+')),
);

export function isApprovedRoleSet(input: readonly string[]): boolean {
  const unique = [...new Set(input)];
  if (!unique.length || unique.length !== input.length) return false;
  if (unique.some((role) => !institutionalRoleSet.has(role))) return false;
  if (unique.includes('SUPER_ADMIN') || unique.includes('TREASURER')) return false;
  if (unique.length === 1) return true;
  for (let i = 0; i < unique.length; i++)
    for (let j = i + 1; j < unique.length; j++)
      if (!approvedPairSet.has([unique[i], unique[j]].sort().join('+'))) return false;
  return true;
}
