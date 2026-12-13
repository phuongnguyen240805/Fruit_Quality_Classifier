/** @jest-environment node */
import type { NextApiRequest, NextApiResponse } from 'next';

import prisma from '@/lib/prisma';
import { recommendations } from '@/lib/recommendations';
import handler from '@/pages/api/scans/[id]';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: { scanHistory: { findFirst: jest.fn() }, $transaction: jest.fn() },
}));
jest.mock('@/lib/recommendations', () => ({
  recommendations: jest.fn().mockResolvedValue('Gemini: xử lý mẫu hỏng'),
}));
jest.mock('@/lib/auth', () => ({
  ...jest.requireActual('@/lib/auth'),
  requireUser: jest.fn().mockResolvedValue({ id: 7, role: 'INSPECTOR' }),
}));
const tx = {
  scanHistory: { findFirst: jest.fn(), update: jest.fn() },
  batch: { updateMany: jest.fn() },
  scanReview: { create: jest.fn() },
};

beforeEach(() => {
  jest.clearAllMocks();
  (prisma.scanHistory.findFirst as jest.Mock).mockResolvedValue({
    id: 1,
    batchId: 2,
  });
  tx.scanHistory.findFirst.mockResolvedValue({ id: 1, batchId: 2 });
  tx.batch.updateMany.mockResolvedValue({ count: 1 });
  (prisma.$transaction as jest.Mock).mockImplementation((work) => work(tx));
});

async function run(body: unknown) {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  await handler(
    { method: 'POST', query: { id: '1' }, body } as unknown as NextApiRequest,
    res as unknown as NextApiResponse
  );
  return res;
}

it('refreshes advice for corrected labels, without changing original AI scores or labels', async () => {
  const res = await run({ fruitType: 'mango', qualityStatus: 'rotten' });
  expect(res.status).toHaveBeenCalledWith(201);
  expect(recommendations).toHaveBeenCalledWith({
    fruitType: 'mango',
    qualityStatus: 'rotten',
    fruitConfidence: null,
    qualityConfidence: null,
    reviewRequired: false,
    source: 'human_review',
  });
  expect(tx.scanHistory.update).toHaveBeenCalledWith({
    where: { id: 1 },
    data: { advice: expect.stringContaining('Theo nhãn người kiểm tra') },
  });
});

it('removes obsolete advice for unsuitable images', async () => {
  await run({ unsuitable: true, notes: 'Ảnh không phù hợp' });
  expect(recommendations).not.toHaveBeenCalled();
  expect(tx.scanHistory.update).toHaveBeenCalledWith({
    where: { id: 1 },
    data: { advice: expect.stringContaining('không áp dụng') },
  });
});

it('rejects inaccessible or closed scans before making any Gemini request', async () => {
  (prisma.scanHistory.findFirst as jest.Mock).mockResolvedValue(null);
  const res = await run({ fruitType: 'mango', qualityStatus: 'rotten' });
  expect(res.status).toHaveBeenCalledWith(409);
  expect(recommendations).not.toHaveBeenCalled();
});
