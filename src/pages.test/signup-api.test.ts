/** @jest-environment node */
import type { NextApiRequest, NextApiResponse } from 'next';

import { verifyPassword } from '@/lib/auth';
import { allowLogin } from '@/lib/loginLimit';
import prisma from '@/lib/prisma';
import handler from '@/pages/api/auth/[action]';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: { $transaction: jest.fn() },
}));
jest.mock('@/lib/loginLimit', () => ({ allowLogin: jest.fn() }));

const valid = {
  name: 'Nguyễn Phương',
  email: 'phuong@example.test',
  password: 'test-password-12345',
  confirmPassword: 'test-password-12345',
};
function request(body: unknown = valid, origin = 'http://localhost:3000') {
  return {
    method: 'POST',
    query: { action: 'signup' },
    body,
    headers: { origin },
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as NextApiRequest;
}
function response() {
  const res = { status: jest.fn(), json: jest.fn(), setHeader: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('Self-service registration', () => {
  const tx = { user: { create: jest.fn() }, session: { create: jest.fn() } };

  beforeEach(() => {
    jest.resetAllMocks();
    process.env.APP_ORIGIN = 'http://localhost:3000';
    (allowLogin as jest.Mock).mockReturnValue(true);
    tx.user.create.mockResolvedValue({ id: 7 });
    tx.session.create.mockResolvedValue({});
    (prisma.$transaction as jest.Mock).mockImplementation(async (work) =>
      work(tx)
    );
  });

  it('normalizes identity, hashes the password and never accepts an admin role', async () => {
    const res = response();
    await handler(
      request({
        ...valid,
        name: ' Nguyễn Phương ',
        email: ' PHUONG@EXAMPLE.TEST ',
        role: 'ADMIN',
      }),
      res as unknown as NextApiResponse
    );
    expect(res.status).toHaveBeenCalledWith(201);
    const user = tx.user.create.mock.calls[0]![0].data;
    expect(user).toMatchObject({
      name: valid.name,
      email: valid.email,
      role: 'INSPECTOR',
    });
    expect(verifyPassword(valid.password, user.passwordHash)).toBe(true);
    expect(user.passwordHash).not.toBe(valid.password);
    expect(tx.session.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 7,
        id: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    });
    expect(res.setHeader).toHaveBeenCalledWith(
      'Set-Cookie',
      expect.stringContaining('HttpOnly; SameSite=Strict')
    );
    expect(res.json).toHaveBeenCalledWith({ success: true });
  });

  it.each([
    { name: ' ' },
    { email: 'invalid-email' },
    { email: `${'x'.repeat(250)}@example.test` },
    { password: 'short', confirmPassword: 'short' },
    { password: 'x'.repeat(201), confirmPassword: 'x'.repeat(201) },
    { confirmPassword: 'not-the-same-password' },
  ])('rejects invalid account data %# before writing', async (change) => {
    const res = response();
    await handler(
      request({ ...valid, ...change }),
      res as unknown as NextApiResponse
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(res.setHeader).not.toHaveBeenCalledWith(
      'Set-Cookie',
      expect.anything()
    );
  });

  it('returns a clear conflict when a concurrent registration uses the same email', async () => {
    tx.user.create.mockRejectedValue({ code: 'P2002' });
    const res = response();
    await handler(request(), res as unknown as NextApiResponse);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(tx.session.create).not.toHaveBeenCalled();
  });

  it('rejects registration from another origin', async () => {
    const res = response();
    await handler(
      request(valid, 'https://other.example'),
      res as unknown as NextApiResponse
    );
    expect(res.status).toHaveBeenCalledWith(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('limits repeated registrations separately from login attempts', async () => {
    (allowLogin as jest.Mock).mockReturnValue(false);
    const res = response();
    await handler(request(), res as unknown as NextApiResponse);
    expect(allowLogin).toHaveBeenCalledWith('signup:127.0.0.1');
    expect(res.status).toHaveBeenCalledWith(429);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
