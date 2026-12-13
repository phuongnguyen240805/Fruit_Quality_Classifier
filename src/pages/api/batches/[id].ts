import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, HttpError, ownerFilter, requireUser } from '@/lib/auth';
import { batchStats, csvCell } from '@/lib/batches';
import { parseBatchInput } from '@/lib/batchInput';
import { positiveId } from '@/lib/domain';
import prisma from '@/lib/prisma';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await requireUser(req, res);
    let id: number;
    try {
      id = positiveId(req.query.id);
    } catch {
      throw new HttpError(400, 'ID không hợp lệ');
    }
    if (req.method === 'GET') {
      const batch = await prisma.batch.findFirst({
        where: { id, ...ownerFilter(user) },
        include: {
          owner: { select: { name: true, email: true } },
          scans: {
            orderBy: { id: 'asc' },
            include: {
              reviews: {
                orderBy: { id: 'desc' },
                take: 1,
                include: { reviewer: { select: { name: true } } },
              },
            },
          },
        },
      });
      if (!batch) throw new HttpError(404, 'Không tìm thấy lô');
      const stats = batchStats(batch.scans, batch.rottenThreshold);
      if (req.query.format === 'csv') {
        const lines = [
          [
            'Mã lô',
            'Mẫu',
            'AI loại',
            'AI chất lượng',
            'Xác nhận loại',
            'Xác nhận chất lượng',
            'Ảnh không phù hợp',
            'Ghi chú',
            'Người xác nhận',
            'Thời gian',
            'Mô hình loại',
            'Mô hình chất lượng',
            'Nguồn kết quả sử dụng',
          ],
          ...batch.scans.map((scan: (typeof batch.scans)[number]) => [
            batch.code,
            scan.id,
            scan.fruitType,
            scan.qualityStatus,
            scan.reviews[0]?.fruitType,
            scan.reviews[0]?.qualityStatus,
            scan.reviews[0]?.unsuitable,
            scan.reviews[0]?.notes,
            scan.reviews[0]?.reviewer.name,
            scan.reviews[0]?.createdAt.toISOString(),
            scan.fruitModelVersion,
            scan.qualityModelVersion,
            scan.reviews.length
              ? 'Người xác nhận'
              : ['AI tự động', 'Cần xem lại'][Number(scan.reviewRequired)],
          ]),
        ];
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="batch-${id}.csv"`
        );
        return res.send(
          `\uFEFF${lines.map((row) => row.map(csvCell).join(',')).join('\r\n')}`
        );
      }
      return res.json({ success: true, data: batch, stats });
    }
    if (req.method === 'PATCH' && req.body?.action === 'update') {
      const input = parseBatchInput(req.body);
      await prisma.$transaction(async (tx) => {
        const locked = await tx.batch.updateMany({
          where: { id, ...ownerFilter(user), status: 'OPEN', activeScans: 0 },
          data: { revision: { increment: 1 } },
        });
        if (!locked.count)
          throw new HttpError(409, 'Lô đã hoàn tất hoặc còn ảnh đang xử lý');
        const batch = await tx.batch.findUniqueOrThrow({ where: { id } });
        const samples = await tx.scanHistory.count({ where: { batchId: id } });
        if (samples && input.fruitType !== batch.fruitType)
          throw new HttpError(409, 'Không đổi loại quả khi lô đã có mẫu');
        await tx.batch.update({ where: { id }, data: input });
      });
      return res.json({ success: true });
    }
    if (req.method === 'PATCH' && req.body?.action === 'complete') {
      await prisma.$transaction(async (tx) => {
        // Acquire the same row lock used by scan reservation and review writes.
        const lock = await tx.batch.updateMany({
          where: { id, ...ownerFilter(user), status: 'OPEN', activeScans: 0 },
          data: { revision: { increment: 1 } },
        });
        if (!lock.count)
          throw new HttpError(
            409,
            'Lô không tồn tại, đã hoàn tất hoặc còn ảnh đang xử lý'
          );
        const scans = await tx.scanHistory.findMany({
          where: { batchId: id },
          include: { reviews: { orderBy: { id: 'desc' }, take: 1 } },
        });
        const stats = batchStats(scans, 100);
        if (
          !(stats.fresh + stats.rotten) ||
          stats.pendingReview ||
          stats.processing ||
          stats.failed
        )
          throw new HttpError(
            409,
            'Cần có mẫu hoàn thành, xem lại các mẫu được cảnh báo và xử lý các mẫu lỗi trước khi chốt lô'
          );
        await tx.batch.update({
          where: { id },
          data: { status: 'COMPLETED', completedAt: new Date() },
        });
      });
      return res.json({ success: true });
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
