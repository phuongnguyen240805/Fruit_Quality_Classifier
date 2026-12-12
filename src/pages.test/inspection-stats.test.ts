/** @jest-environment node */
import type { NextApiRequest, NextApiResponse } from 'next';

import prisma from '@/lib/prisma';
import handler from '@/pages/api/inspection-stats';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: { batch: { findMany: jest.fn() } },
}));
jest.mock('@/lib/auth', () => {
  const original = jest.requireActual('@/lib/auth');
  return {
    ...original,
    requireUser: jest.fn().mockResolvedValue({ id: 7, role: 'INSPECTOR' }),
  };
});
function response() {
  const result = { status: jest.fn(), json: jest.fn(), end: jest.fn() };
  result.status.mockReturnValue(result);
  return result;
}
function request(query: Record<string, string>) {
  return { method: 'GET', query } as unknown as NextApiRequest;
}

describe('Confirmed inspection statistics', () => {
  it('filters ownership and dates and groups by reviewed fruit, preserving AI labels', async () => {
    const sample = {
      id: 1,
      fruitType: 'apple',
      qualityStatus: 'fresh',
      processStatus: 'COMPLETED',
      reviews: [
        { fruitType: 'mango', qualityStatus: 'rotten', unsuitable: false },
      ],
    };
    (prisma.batch.findMany as jest.Mock).mockResolvedValue([
      {
        id: 3,
        code: 'B3',
        name: 'Test',
        fruitType: 'apple',
        createdAt: new Date(),
        rottenThreshold: 20,
        status: 'OPEN',
        scans: [sample],
      },
    ]);
    const res = response();
    await handler(
      request({ from: '2026-12-01', to: '2026-12-12', fruit: 'apple' }),
      res as unknown as NextApiResponse
    );
    expect(prisma.batch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          ownerId: 7,
          fruitType: 'apple',
          createdAt: {
            gte: new Date('2026-11-30T17:00:00Z'),
            lt: new Date('2026-12-12T17:00:00Z'),
          },
        },
      })
    );
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          totals: expect.objectContaining({
            rotten: 1,
            fresh: 0,
            corrected: 1,
          }),
          byFruit: { mango: { fresh: 0, rotten: 1 } },
        }),
      })
    );
    expect(sample.qualityStatus).toBe('fresh');
  });

  it.each([
    { from: '2026-02-30', to: '2026-12-12' },
    { from: '2025-01-01', to: '2026-12-12' },
    { from: '2026-12-12', to: '2026-01-01' },
  ])('rejects invalid date ranges: %s', async (query) => {
    const res = response();
    await handler(request(query), res as unknown as NextApiResponse);
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
