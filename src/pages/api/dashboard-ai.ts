import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, ownerFilter, requireUser } from '@/lib/auth';
import prisma from '@/lib/prisma';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await requireUser(req, res);
    if (req.method !== 'POST') return res.status(405).end();
    const date = req.body?.date;
    if (
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    ) {
      return res
        .status(400)
        .json({ success: false, error: 'Ngày không hợp lệ' });
    }
    const start = new Date(`${date}T00:00:00+07:00`);
    const end = new Date(start.getTime() + 24 * 3600_000);
    const records = await prisma.scanHistory.findMany({
      where: {
        ...ownerFilter(user),
        processStatus: 'COMPLETED',
        createdAt: { gte: start, lt: end },
      },
      select: { qualityStatus: true },
    });
    const rotten = records.filter(
      (record) => record.qualityStatus === 'rotten'
    ).length;
    return res.json({
      success: true,
      source: 'heuristics',
      report: `### Tổng hợp dự đoán AI ngày ${date}\n\nCó ${records.length} mẫu hoàn thành, ${rotten} mẫu được AI dự đoán hỏng.\n\nĐây là dự đoán chưa thay thế xác nhận của người kiểm tra. Xem từng lô để thống kê các mẫu đã xác nhận. Không suy rộng kết quả mẫu thành chất lượng toàn bộ lô hoặc chẩn đoán bệnh.`,
    });
  } catch (error) {
    return apiError(res, error);
  }
}
