import { randomBytes } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';

import {
  apiError,
  checkOrigin,
  HttpError,
  requireUser,
  sessionCookie,
  tokenHash,
  verifyPassword,
} from '@/lib/auth';
import { allowLogin } from '@/lib/loginLimit';
import prisma from '@/lib/prisma';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { action } = req.query;
    if (action === 'me' && req.method === 'GET')
      return res.json({ success: true, user: await requireUser(req, res) });
    if (action === 'login' && req.method === 'POST') {
      checkOrigin(req);
      if (!allowLogin(req.socket.remoteAddress || 'unknown'))
        throw new HttpError(
          429,
          'Quá nhiều lần đăng nhập. Thử lại sau 15 phút.'
        );
      const { email, password } = req.body || {};
      if (
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        email.length > 255 ||
        password.length > 200
      ) {
        throw new HttpError(400, 'Thông tin đăng nhập không hợp lệ');
      }
      const user = await prisma.user.findUnique({
        where: { email: email.trim().toLowerCase() },
      });
      if (!user?.passwordHash || !verifyPassword(password, user.passwordHash))
        throw new HttpError(401, 'Email hoặc mật khẩu không đúng');
      const token = randomBytes(32).toString('hex');
      await prisma.session.create({
        data: {
          id: tokenHash(token),
          userId: user.id,
          expiresAt: new Date(Date.now() + 8 * 3600_000),
        },
      });
      res.setHeader('Set-Cookie', sessionCookie(token, 8 * 3600));
      return res.json({ success: true });
    }
    if (action === 'logout' && req.method === 'POST') {
      await requireUser(req, res);
      await prisma.session.deleteMany({
        where: { id: tokenHash(req.cookies.fruit_session!) },
      });
      res.setHeader('Set-Cookie', sessionCookie('', 0));
      return res.json({ success: true });
    }
    return res
      .status(405)
      .json({ success: false, error: 'Phương thức không được hỗ trợ' });
  } catch (error) {
    return apiError(res, error);
  }
}
