/** @jest-environment node */
import type { NextApiRequest, NextApiResponse } from 'next';

import prisma from '@/lib/prisma';
import handler from '@/pages/api/batches/[id]';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: { $transaction: jest.fn() },
}));
jest.mock('@/lib/auth', () => {
  const original = jest.requireActual('@/lib/auth');
  return {
    ...original,
    requireUser: jest.fn().mockResolvedValue({ id: 2, role: 'INSPECTOR' }),
  };
});

function response() {
  const res = {
    status: jest.fn(),
    json: jest.fn(),
    end: jest.fn(),
    setHeader: jest.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}
function request() {
  return {
    method: 'PATCH',
    query: { id: '3' },
    body: { action: 'complete' },
  } as unknown as NextApiRequest;
}

describe('Batch completion gates', () => {
  const tx = {
    batch: { updateMany: jest.fn(), update: jest.fn() },
    scanHistory: { findMany: jest.fn() },
  };

  beforeEach(() => {
    (prisma.$transaction as jest.Mock).mockImplementation(async (work) =>
      work(tx)
    );
    tx.batch.updateMany.mockResolvedValue({ count: 1 });
    tx.batch.update.mockReset();
  });

  it('locks only the permitted open batch with no active scan', async () => {
    tx.batch.updateMany.mockResolvedValue({ count: 0 });
    const res = response();
    await handler(request(), res as unknown as NextApiResponse);
    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: { id: 3, ownerId: 2, status: 'OPEN', activeScans: 0 },
      data: { revision: { increment: 1 } },
    });
    expect(res.status).toHaveBeenCalledWith(409);
    expect(tx.batch.update).not.toHaveBeenCalled();
  });

  it('does not close a batch containing unconfirmed samples', async () => {
    tx.scanHistory.findMany.mockResolvedValue([
      { processStatus: 'COMPLETED', reviews: [] },
    ]);
    const res = response();
    await handler(request(), res as unknown as NextApiResponse);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(tx.batch.update).not.toHaveBeenCalled();
  });

  it('does not close a batch with only unsuitable images', async () => {
    tx.scanHistory.findMany.mockResolvedValue([
      { processStatus: 'COMPLETED', reviews: [{ unsuitable: true }] },
    ]);
    const res = response();
    await handler(request(), res as unknown as NextApiResponse);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(tx.batch.update).not.toHaveBeenCalled();
  });

  it('closes a fully reviewed batch without modifying original predictions', async () => {
    tx.scanHistory.findMany.mockResolvedValue([
      {
        processStatus: 'COMPLETED',
        fruitType: 'apple',
        qualityStatus: 'fresh',
        reviews: [
          { unsuitable: false, fruitType: 'apple', qualityStatus: 'rotten' },
        ],
      },
    ]);
    const res = response();
    await handler(request(), res as unknown as NextApiResponse);
    expect(tx.batch.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { status: 'COMPLETED', completedAt: expect.any(Date) },
    });
    expect(res.json).toHaveBeenCalledWith({ success: true });
  });
});
