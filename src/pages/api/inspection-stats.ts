import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, HttpError, ownerFilter, requireUser } from '@/lib/auth';
import { batchStats } from '@/lib/batches';
import { isFruit } from '@/lib/domain';
import prisma from '@/lib/prisma';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await requireUser(req, res);
    if (req.method !== 'GET') return res.status(405).end();
    const { from, to, fruit } = req.query;
    const validDate = (value: unknown): value is string =>
      typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value;
    if (
      !validDate(from) ||
      !validDate(to) ||
      from > to ||
      (fruit && !isFruit(fruit))
    )
      throw new HttpError(400, 'Bộ lọc không hợp lệ');
    const start = new Date(`${from}T00:00:00+07:00`);
    const end = new Date(
      new Date(`${to}T00:00:00+07:00`).getTime() + 24 * 3600_000
    );
    if (end.getTime() - start.getTime() > 366 * 24 * 3600_000)
      throw new HttpError(400, 'Chọn tối đa 366 ngày');
    const batches = await prisma.batch.findMany({
      where: {
        ...ownerFilter(user),
        createdAt: { gte: start, lt: end },
        ...(fruit ? { fruitType: fruit as string } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 501,
      include: {
        scans: {
          select: {
            id: true,
            fruitType: true,
            qualityStatus: true,
            processStatus: true,
            reviewRequired: true,
            reviews: {
              orderBy: { id: 'desc' },
              take: 1,
              select: {
                fruitType: true,
                qualityStatus: true,
                unsuitable: true,
              },
            },
          },
        },
      },
    });
    if (batches.length > 500)
      throw new HttpError(400, 'Có hơn 500 lô. Hãy thu hẹp khoảng ngày');
    const rows = batches.map((batch) => ({
      id: batch.id,
      code: batch.code,
      name: batch.name,
      fruitType: batch.fruitType,
      createdAt: batch.createdAt,
      status: batch.status,
      stats: batchStats(batch.scans, batch.rottenThreshold),
    }));
    const totals = {
      samples: 0,
      automatic: 0,
      fresh: 0,
      rotten: 0,
      pending: 0,
      unsuitable: 0,
      corrected: 0,
      alerts: 0,
    };
    const byFruit: Record<string, { fresh: number; rotten: number }> = {};
    rows.forEach((row) => {
      totals.samples += row.stats.total;
      totals.automatic += row.stats.automatic;
      totals.fresh += row.stats.fresh;
      totals.rotten += row.stats.rotten;
      totals.pending += row.stats.pendingReview;
      totals.unsuitable += row.stats.unsuitable;
      totals.corrected += row.stats.corrected;
      if (row.stats.alert) totals.alerts += 1;
    });
    // Group by the reviewed fruit label, not the batch's expected crop.
    batches.forEach((batch) =>
      batch.scans.forEach((scan: (typeof batch.scans)[number]) => {
        if (scan.processStatus !== 'COMPLETED') return;
        const review =
          scan.reviews[0] ||
          (scan.reviewRequired === false
            ? {
                fruitType: scan.fruitType,
                qualityStatus: scan.qualityStatus,
                unsuitable: false,
              }
            : null);
        if (!review || review.unsuitable || !review.fruitType) return;
        const count = byFruit[review.fruitType] || { fresh: 0, rotten: 0 };
        if (review.qualityStatus === 'fresh') count.fresh += 1;
        if (review.qualityStatus === 'rotten') count.rotten += 1;
        byFruit[review.fruitType] = count;
      })
    );
    return res.json({ success: true, data: { rows, totals, byFruit } });
  } catch (error) {
    return apiError(res, error);
  }
}
