import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, HttpError, ownerFilter, requireUser } from '@/lib/auth';
import { isFruit, positiveId } from '@/lib/domain';
import prisma from '@/lib/prisma';
import { recommendations } from '@/lib/recommendations';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await requireUser(req, res);
    if (req.method !== 'POST') return res.status(405).end();
    let id: number;
    try {
      id = positiveId(req.query.id);
    } catch {
      throw new HttpError(400, 'ID không hợp lệ');
    }
    const {
      fruitType,
      qualityStatus,
      unsuitable = false,
      notes = '',
    } = req.body || {};
    if (
      typeof unsuitable !== 'boolean' ||
      typeof notes !== 'string' ||
      notes.length > 4000 ||
      (!unsuitable &&
        (!isFruit(fruitType) ||
          !['fresh', 'rotten'].includes(qualityStatus))) ||
      (unsuitable && !notes.trim())
    )
      throw new HttpError(400, 'Nhãn xác nhận hoặc ghi chú không hợp lệ');
    const permitted = await prisma.scanHistory.findFirst({
      where: {
        id,
        ...ownerFilter(user),
        processStatus: 'COMPLETED',
        batch: { status: 'OPEN' },
      },
    });
    if (!permitted)
      throw new HttpError(409, 'Mẫu không tồn tại hoặc lô đã hoàn tất');
    // Generate outside the transaction so a slow external service cannot hold the batch lock.
    const advice = unsuitable
      ? 'Ảnh không phù hợp; không áp dụng khuyến nghị từ dự đoán trước đó.'
      : `Theo nhãn người kiểm tra xác nhận:\n${await recommendations({
          fruitType,
          qualityStatus,
          fruitConfidence: null,
          qualityConfidence: null,
          reviewRequired: false,
          source: 'human_review',
        })}`;
    await prisma.$transaction(async (tx) => {
      const scan = await tx.scanHistory.findFirst({
        where: { id, ...ownerFilter(user), processStatus: 'COMPLETED' },
      });
      if (!scan?.batchId)
        throw new HttpError(404, 'Không tìm thấy mẫu trong lô');
      const lock = await tx.batch.updateMany({
        where: { id: scan.batchId, status: 'OPEN', ...ownerFilter(user) },
        data: { revision: { increment: 1 } },
      });
      if (!lock.count) throw new HttpError(409, 'Lô đã hoàn tất');
      await tx.scanReview.create({
        data: {
          scanId: id,
          reviewerId: user.id,
          unsuitable,
          notes,
          fruitType: unsuitable ? null : fruitType,
          qualityStatus: unsuitable ? null : qualityStatus,
        },
      });
      await tx.scanHistory.update({ where: { id }, data: { advice } });
    });
    return res.status(201).json({ success: true });
  } catch (error) {
    return apiError(res, error);
  }
}
