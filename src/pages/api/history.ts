/**
 * pages/api/history.ts — API Route cho lịch sử quét
 * ====================================================
 * GET  /api/history?page=1&limit=10   → Lấy danh sách lịch sử
 * DELETE /api/history?id=5            → Xoá bản ghi theo ID
 */

import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, HttpError, ownerFilter, requireUser } from '@/lib/auth';
import { positiveId } from '@/lib/domain';
import { removeImage } from '@/lib/images';
import prisma from '@/lib/prisma';

interface HistoryItem {
  id: number;
  createdAt: string;
  fruitType: string;
  fruitConfidence: number;
  qualityStatus: string;
  qualityConfidence: number;
  originalImage: string | null;
  heatmapImage: string | null;
  advice: string | null;
  province: string | null;
  season: string | null;
  weather: string | null;
  temperature: number | null;
  humidity: number | null;
}

interface HistoryListResponse {
  success: true;
  data: HistoryItem[];
  total: number;
  page: number;
  totalPages: number;
}

interface SuccessResponse {
  success: true;
  message: string;
}

interface ErrorResponse {
  success: false;
  error: string;
}

type ApiResponse = HistoryListResponse | SuccessResponse | ErrorResponse;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  let user: Awaited<ReturnType<typeof requireUser>>;
  try {
    user = await requireUser(req, res);
  } catch (error) {
    return apiError(res, error);
  }
  // ── GET: Lấy lịch sử quét (có phân trang) ────────────────────────────
  if (req.method === 'GET') {
    try {
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(50, Number(req.query.limit || 10));
      if (
        !Number.isSafeInteger(page) ||
        !Number.isSafeInteger(limit) ||
        limit < 1
      )
        return res
          .status(400)
          .json({ success: false, error: 'Phân trang không hợp lệ' });
      const skip = (page - 1) * limit;

      const [records, total] = await Promise.all([
        prisma.scanHistory.findMany({
          where: { ...ownerFilter(user), processStatus: 'COMPLETED' },
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          // Không SELECT ảnh base64 trong list để tránh response quá nặng
          select: {
            id: true,
            createdAt: true,
            fruitType: true,
            fruitConfidence: true,
            qualityStatus: true,
            qualityConfidence: true,
            originalImage: false, // Không lấy ảnh trong danh sách
            heatmapImage: false, // Không lấy heatmap trong danh sách
            advice: true,
            province: true,
            season: true,
            weather: true,
            temperature: true,
            humidity: true,
          },
        }),
        prisma.scanHistory.count({
          where: { ...ownerFilter(user), processStatus: 'COMPLETED' },
        }),
      ]);

      const data: HistoryItem[] = records.map((r) => ({
        id: r.id,
        createdAt: r.createdAt.toISOString(),
        fruitType: r.fruitType,
        fruitConfidence: r.fruitConfidence,
        qualityStatus: r.qualityStatus,
        qualityConfidence: r.qualityConfidence,
        originalImage: null,
        heatmapImage: null,
        advice: r.advice,
        province: r.province,
        season: r.season,
        weather: r.weather,
        temperature: r.temperature,
        humidity: r.humidity,
      }));

      return res.status(200).json({
        success: true,
        data,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      });
    } catch (err) {
      console.error('[history GET]', err);
      return res.status(500).json({ success: false, error: 'Lỗi truy vấn DB' });
    }
  }

  // ── DELETE: Xoá bản ghi ───────────────────────────────────────────────
  if (req.method === 'DELETE') {
    let id: number;
    try {
      id = positiveId(req.query.id);
    } catch {
      return res.status(400).json({ success: false, error: 'ID không hợp lệ' });
    }

    try {
      const images = await prisma.$transaction(async (tx) => {
        const record = await tx.scanHistory.findFirst({
          where: { id, ...ownerFilter(user) },
        });
        if (!record) throw new HttpError(404, 'Không tìm thấy bản ghi');
        if (record.batchId) {
          const lock = await tx.batch.updateMany({
            where: { id: record.batchId, status: 'OPEN' },
            data: { revision: { increment: 1 } },
          });
          if (!lock.count) throw new HttpError(409, 'Lô đã hoàn tất');
        }
        if (record.processStatus === 'PROCESSING')
          throw new HttpError(409, 'Mẫu đang xử lý');
        if (await tx.scanReview.count({ where: { scanId: id } }))
          throw new HttpError(409, 'Giữ mẫu đã xác nhận để bảo toàn lịch sử');
        await tx.scanHistory.delete({ where: { id } });
        return [record.originalImage, record.heatmapImage];
      });
      await Promise.all(
        images
          .filter((url): url is string => !!url)
          .map((url) => removeImage(url).catch(console.error))
      );
      return res
        .status(200)
        .json({ success: true, message: `Đã xoá bản ghi #${id}` });
    } catch (err) {
      if (err instanceof HttpError) return apiError(res, err);
      console.error('[history DELETE]', err);
      return res
        .status(404)
        .json({ success: false, error: 'Không tìm thấy bản ghi' });
    }
  }

  return res
    .status(405)
    .json({ success: false, error: 'Phương thức không được hỗ trợ' });
}
