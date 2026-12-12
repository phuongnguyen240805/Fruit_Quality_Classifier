import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, ownerFilter, requireUser } from '@/lib/auth';
import { parseBatchInput } from '@/lib/batchInput';
import prisma from '@/lib/prisma';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await requireUser(req, res);
    if (req.method === 'GET') {
      const batches = await prisma.batch.findMany({
        where: ownerFilter(user),
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { _count: { select: { scans: true } } },
      });
      return res.json({ success: true, data: batches });
    }
    if (req.method === 'POST') {
      const input = parseBatchInput(req.body || {});
      const batch = await prisma.batch.create({
        data: { ...input, ownerId: user.id },
      });
      return res.status(201).json({ success: true, data: batch });
    }
    return res.status(405).end();
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002')
      return res
        .status(409)
        .json({ success: false, error: 'Mã lô đã tồn tại' });
    return apiError(res, error);
  }
}
