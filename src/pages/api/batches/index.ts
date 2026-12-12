import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, HttpError, ownerFilter, requireUser } from '@/lib/auth';
import { isFruit } from '@/lib/domain';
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
      const {
        code,
        name,
        fruitType,
        supplier,
        quantity,
        unit,
        receivedAt,
        notes,
        rottenThreshold = 20,
      } = req.body || {};
      if (
        typeof code !== 'string' ||
        !/^[A-Za-z0-9_-]{1,50}$/.test(code) ||
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 100 ||
        !isFruit(fruitType) ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        typeof unit !== 'string' ||
        !unit.trim() ||
        unit.length > 30 ||
        typeof receivedAt !== 'string' ||
        !Number.isFinite(Date.parse(receivedAt)) ||
        typeof rottenThreshold !== 'number' ||
        !Number.isFinite(rottenThreshold) ||
        rottenThreshold < 0 ||
        rottenThreshold > 100 ||
        (supplier != null &&
          (typeof supplier !== 'string' || supplier.length > 150)) ||
        (notes != null && (typeof notes !== 'string' || notes.length > 4000))
      )
        throw new HttpError(400, 'Thông tin lô không hợp lệ');
      const batch = await prisma.batch.create({
        data: {
          code,
          name: name.trim(),
          fruitType,
          supplier,
          quantity,
          unit,
          receivedAt: new Date(receivedAt),
          notes,
          rottenThreshold,
          ownerId: user.id,
        },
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
