/** @jest-environment node */
import type { NextApiRequest, NextApiResponse } from 'next';

import {
  checkOrigin,
  hashPassword,
  ownerFilter,
  requireUser,
  tokenHash,
  verifyPassword,
} from './auth';
import prisma from './prisma';

jest.mock('./prisma', () => ({
  __esModule: true,
  default: { session: { findUnique: jest.fn() } },
}));

const response = { setHeader: jest.fn() } as unknown as NextApiResponse;
function request(origin?: string, method = 'GET') {
  return {
    method,
    headers: { origin },
    cookies: { fruit_session: 'a'.repeat(64) },
  } as unknown as NextApiRequest;
}

describe('Session and ownership controls', () => {
  beforeEach(() => {
    process.env.APP_ORIGIN = 'http://localhost:3000';
  });

  it('verifies salted passwords and rejects wrong passwords', () => {
    const encoded = hashPassword('a-long-example-password');
    expect(verifyPassword('a-long-example-password', encoded)).toBe(true);
    expect(verifyPassword('wrong', encoded)).toBe(false);
    expect(hashPassword('a-long-example-password')).not.toBe(encoded);
  });

  it('rejects cross-origin writes and missing configuration', () => {
    expect(() =>
      checkOrigin(request('https://attacker.test', 'POST'))
    ).toThrow();
    expect(() => checkOrigin(request(undefined, 'POST'))).toThrow();
    delete process.env.APP_ORIGIN;
    expect(() =>
      checkOrigin(request('http://localhost:3000', 'POST'))
    ).toThrow();
  });

  it('stores and looks up only the hash of the cookie token', async () => {
    (prisma.session.findUnique as jest.Mock).mockResolvedValue({
      expiresAt: new Date(Date.now() + 10000),
      user: { id: 2, role: 'INSPECTOR', email: 'a@example.test' },
    });
    const user = await requireUser(request(), response);
    expect(prisma.session.findUnique).toHaveBeenCalledWith({
      where: { id: tokenHash('a'.repeat(64)) },
      include: { user: true },
    });
    expect(ownerFilter(user)).toEqual({ ownerId: 2 });
    expect(ownerFilter({ ...user, role: 'ADMIN' })).toEqual({});
  });

  it('rejects expired sessions', async () => {
    (prisma.session.findUnique as jest.Mock).mockResolvedValue({
      expiresAt: new Date(0),
      user: {},
    });
    await expect(requireUser(request(), response)).rejects.toMatchObject({
      status: 401,
    });
  });
});
