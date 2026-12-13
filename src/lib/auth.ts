import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';

import prisma from './prisma';

const COOKIE = 'fruit_session';
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
export function verifyPassword(password: string, encoded: string): boolean {
  const [salt, hash] = encoded.split(':');
  if (!salt || !hash || !/^[a-f0-9]{128}$/.test(hash)) return false;
  return timingSafeEqual(
    Buffer.from(hash, 'hex'),
    scryptSync(password, salt, 64)
  );
}
export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
export function checkOrigin(req: NextApiRequest) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method || '')) return;
  const configured = process.env.APP_ORIGIN;
  if (!configured) throw new HttpError(503, 'Chưa cấu hình APP_ORIGIN');
  const expected = new URL(configured);
  if (req.headers.origin === expected.origin) return;
  // Next dev may be opened through either local loopback name on the same port.
  if (
    process.env.NODE_ENV === 'development' &&
    typeof req.headers.origin === 'string'
  ) {
    try {
      const actual = new URL(req.headers.origin);
      if (
        req.headers.origin === actual.origin &&
        expected.protocol === 'http:' &&
        actual.protocol === expected.protocol &&
        actual.port === expected.port &&
        LOOPBACK_HOSTS.includes(expected.hostname) &&
        LOOPBACK_HOSTS.includes(actual.hostname)
      )
        return;
    } catch {
      /* A missing or malformed origin is rejected below. */
    }
  }
  throw new HttpError(403, 'Nguồn yêu cầu không hợp lệ');
}
export async function requireUser(req: NextApiRequest, res: NextApiResponse) {
  checkOrigin(req);
  res.setHeader('Cache-Control', 'no-store');
  const token = req.cookies[COOKIE];
  if (!token || !/^[a-f0-9]{64}$/.test(token))
    throw new HttpError(401, 'Vui lòng đăng nhập');
  const session = await prisma.session.findUnique({
    where: { id: tokenHash(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt <= new Date())
    throw new HttpError(401, 'Phiên đăng nhập đã hết hạn');
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
  };
}
export type Actor = Awaited<ReturnType<typeof requireUser>>;
export function ownerFilter(user: Actor) {
  return user.role === 'ADMIN' ? {} : { ownerId: user.id };
}
export function sessionCookie(token: string, maxAge: number) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${
    process.env.NODE_ENV === 'production' ? '; Secure' : ''
  }`;
}
export function apiError(res: NextApiResponse, error: unknown) {
  if (error instanceof HttpError)
    return res
      .status(error.status)
      .json({ success: false, error: error.message });
  console.error(error);
  return res
    .status(500)
    .json({ success: false, error: 'Không thể xử lý yêu cầu' });
}
