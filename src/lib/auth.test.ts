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

describe('Development loopback origins', () => {
  const originalEnvironment = process.env.NODE_ENV;

  beforeEach(() => {
    Object.assign(process.env, {
      NODE_ENV: 'development',
      APP_ORIGIN: 'http://localhost:3310',
    });
  });

  afterEach(() => {
    Object.assign(process.env, { NODE_ENV: originalEnvironment });
  });

  it.each([
    'http://localhost:3310',
    'http://127.0.0.1:3310',
    'http://[::1]:3310',
  ])('accepts %s in dev on the configured loopback port', (origin) => {
    expect(() => checkOrigin(request(origin, 'POST'))).not.toThrow();
  });

  it('also accepts localhost when dev is configured with 127.0.0.1', () => {
    process.env.APP_ORIGIN = 'http://127.0.0.1:3310';
    expect(() =>
      checkOrigin(request('http://localhost:3310', 'POST'))
    ).not.toThrow();
  });

  it.each([
    undefined,
    'null',
    'bad-origin',
    'http://127.0.0.1:3311',
    'https://127.0.0.1:3310',
    'http://localhost.attacker.test:3310',
    'http://127.0.0.2:3310',
    'http://localhost:3310/path',
  ])('rejects unrelated origin %s even in dev', (origin) => {
    expect(() => checkOrigin(request(origin, 'POST'))).toThrow(
      'Nguồn yêu cầu không hợp lệ'
    );
  });

  it('does not allow loopback aliases when the configured app is remote', () => {
    process.env.APP_ORIGIN = 'http://app.example:3310';
    expect(() =>
      checkOrigin(request('http://localhost:3310', 'POST'))
    ).toThrow();
  });

  it('keeps exact origin matching in production', () => {
    Object.assign(process.env, { NODE_ENV: 'production' });
    expect(() =>
      checkOrigin(request('http://localhost:3310', 'POST'))
    ).not.toThrow();
    expect(() =>
      checkOrigin(request('http://127.0.0.1:3310', 'POST'))
    ).toThrow();
    process.env.APP_ORIGIN = 'https://app.example';
    expect(() =>
      checkOrigin(request('https://app.example', 'POST'))
    ).not.toThrow();
    expect(() => checkOrigin(request('http://app.example', 'POST'))).toThrow();
  });
});
