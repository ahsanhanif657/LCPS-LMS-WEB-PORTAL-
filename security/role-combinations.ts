import { roles } from '@/lib/lms/types';

/**
 * Exact additional role sets approved for the initial multi-role rollout.
 * Single-role accounts remain valid. Unlisted combinations, including any
 * SUPER_ADMIN combination, require explicit review and a versioned code change.
 */
const approvedRoleSets = new Set(['ADMIN+STUDENT', 'HOD+TEACHER', 'STUDENT+TEACHER']);

export function isApprovedRoleSet(input: readonly string[]): boolean {
  if (!input.length || new Set(input).size !== input.length) return false;
  if (input.some((role) => !roles.includes(role as (typeof roles)[number]))) return false;
  if (input.length === 1) return true;
  if (input.length !== 2) return false;
  return approvedRoleSets.has([...input].sort().join('+'));
}
