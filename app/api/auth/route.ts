import { roles } from '@/lib/lms/types';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ensureDatabase } from '@/lib/database';
import { stmt, db, context, auditStmt, AppError } from '@/lib/lms/service';
import { token, digest, hashPassword, verifyPassword } from '@/security/passwords';
import { sameOrigin, jsonBody, clientKey, cookieOptions } from '@/security/requests';
import { rateLimit } from '@/security/rate-limit';
import { Row } from '@/lib/lms/types';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    const body = await jsonBody(req, 10000);
    await ensureDatabase();
    if (!(await stmt("SELECT value FROM settings WHERE key='college_auth_v2'").first()))
      throw new AppError('First administrator setup is required. Open /setup.', 428);
    const jar = await cookies(),
      clear = () => jar.set('lcps_session', '', { ...cookieOptions(), maxAge: 0 });
    if (body.action === 'logout') {
      const value = jar.get('lcps_session')?.value;
      if (value)
        await stmt('DELETE FROM loginSessions WHERE tokenHash=?', [await digest(value)]).run();
      clear();
      return NextResponse.json({ ok: true });
    }
    await rateLimit('auth-ip:' + (await clientKey()), 100);
    if (body.action === 'change') {
      const c = await context(false, true);
      await rateLimit('password-change:' + c.user.id, 10);
      const cred = await stmt('SELECT hash FROM credentials WHERE userId=?', [
        c.user.id,
      ]).first<Row>();
      if (!cred || !(await verifyPassword(body.currentPassword, cred.hash)))
        throw new AppError('Current password is incorrect.');
      if (body.currentPassword === body.newPassword)
        throw new AppError('Choose a different new password.');
      let hash;
      try {
        hash = await hashPassword(body.newPassword);
      } catch (e) {
        throw new AppError((e as Error).message);
      }
      await db().batch([
        stmt('UPDATE users SET passwordChangeRequired=0,passwordPolicyVersion=1 WHERE id=?', [
          c.user.id,
        ]),
        stmt('UPDATE credentials SET hash=? WHERE userId=?', [hash, c.user.id]),
        stmt('DELETE FROM loginSessions WHERE userId=?', [c.user.id]),
        stmt('DELETE FROM loginLimits WHERE key=?', ['password-change:' + c.user.id]),
        auditStmt(c.user, 'password-change', 'users', c.user.id),
      ]);
      clear();
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'switchRole') {
      const c = await context(false, true);
      const target = typeof body.role === 'string' ? body.role : '';
      if (c.isOwner) {
        if (!['SUPER_ADMIN', 'STUDENT'].includes(target))
          throw new AppError('That portal is unavailable to the owner.', 403);
        if (target === 'STUDENT') {
          const ready = await stmt(
            `SELECT 1
             FROM users u
             JOIN userRoles r ON r.userId=u.id AND r.role='STUDENT' AND r.active=1
             JOIN studentProfiles sp ON sp.userId=u.id
             JOIN departments d ON d.id=u.departmentId AND d.active!=0
             JOIN programs p ON p.id=u.programId AND p.departmentId=u.departmentId AND p.active!=0
             JOIN sessions s ON s.id=u.sessionId AND s.active!=0
             JOIN batches b ON b.id=u.batchId AND b.departmentId=u.departmentId
               AND b.programId=u.programId AND b.sessionId=u.sessionId AND b.active!=0
             WHERE u.id=? AND u.departmentId IS NOT NULL AND u.programId IS NOT NULL
               AND u.sessionId IS NOT NULL AND u.batchId IS NOT NULL
             LIMIT 1`,
            [c.actual.id],
          ).first();
          if (!ready) throw new AppError('Complete the owner Student enrollment first.', 403);
        }
      } else {
        const membership = await stmt(
          'SELECT role FROM userRoles WHERE userId=? AND role=? AND active=1',
          [c.user.id, target],
        ).first<{ role: string }>();
        if (!membership) throw new AppError('Role membership is unavailable.', 403);
      }
      const value = jar.get('lcps_session')?.value;
      if (!value) throw new AppError('Session is unavailable.', 401);
      await stmt('UPDATE loginSessions SET activeRole=? WHERE tokenHash=?', [
        target,
        await digest(value),
      ]).run();
      return NextResponse.json({ ok: true });
    }
    if (body.action !== 'login') throw new AppError('Unknown authentication action.');
    const username =
      typeof body.username === 'string' ? body.username.trim().toLowerCase().slice(0, 100) : '';
    const key = 'auth-user:' + (await digest(username));
    await rateLimit(key, 10);
    const user = await stmt(
      'SELECT users.*,credentials.hash FROM users JOIN credentials ON credentials.userId=users.id WHERE lower(username)=lower(?) AND active=1 AND demo=0',
      [username],
    ).first<Row>();
    const dummy = 'pbkdf2$100000$' + '0'.repeat(64) + '$' + '0'.repeat(64);
    const valid = await verifyPassword(body.password, user?.hash || dummy);
    if (!user || !roles.includes(user.role) || !valid)
      throw new AppError('Invalid username or password.', 401);
    const owner = await stmt("SELECT value FROM settings WHERE key='owner'").first<{
      value: string;
    }>();
    let activeRole = user.role;
    if (owner?.value === user.id) activeRole = 'SUPER_ADMIN';
    else {
      const membership = await stmt(
        'SELECT role FROM userRoles WHERE userId=? AND active=1 AND role=?',
        [user.id, user.role],
      ).first<{ role: string }>();
      if (!membership) {
        const fallback = await stmt(
          'SELECT role FROM userRoles WHERE userId=? AND active=1 ORDER BY role LIMIT 1',
          [user.id],
        ).first<{ role: string }>();
        if (fallback) activeRole = fallback.role;
      }
    }
    const value = token(),
      old = jar.get('lcps_session')?.value;
    await db().batch([
      stmt('DELETE FROM loginSessions WHERE expires<?', [Date.now()]),
      stmt('DELETE FROM loginLimits WHERE expires<? OR key=?', [Date.now(), key]),
      ...(old ? [stmt('DELETE FROM loginSessions WHERE tokenHash=?', [await digest(old)])] : []),
      stmt('INSERT INTO loginSessions(tokenHash,userId,expires,activeRole) VALUES(?,?,?,?)', [
        await digest(value),
        user.id,
        Date.now() + 28800000,
        activeRole,
      ]),
    ]);
    jar.set('lcps_session', value, cookieOptions());
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof AppError
            ? e.message
            : 'Unable to complete sign-in. Check server configuration and try again.',
      },
      { status: e instanceof AppError ? e.status : 400 },
    );
  }
}
