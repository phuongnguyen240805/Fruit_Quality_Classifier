/**
 * pages/api/history.ts — API Route cho lịch sử quét
 * ====================================================
 * GET  /api/history?page=1&limit=10   → Lấy danh sách lịch sử
 * DELETE /api/history?id=5            → Xoá bản ghi theo ID
 */

import type { NextApiRequest, NextApiResponse } from 'next';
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
  // ── GET: Lấy lịch sử quét (có phân trang) ────────────────────────────
  if (req.method === 'GET') {
    try {
      const page = Math.max(1, parseInt((req.query.page as string) ?? '1', 10));
      const limit = Math.min(50, parseInt((req.query.limit as string) ?? '10', 10));
      const skip = (page - 1) * limit;

      const [records, total] = await Promise.all([
        prisma.scanHistory.findMany({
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
            originalImage: false,  // Không lấy ảnh trong danh sách
            heatmapImage: false,   // Không lấy heatmap trong danh sách
            advice: true,
            province: true,
            season: true,
            weather: true,
            temperature: true,
            humidity: true,
          },
        }),
        prisma.scanHistory.count(),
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
    const id = parseInt((req.query.id as string) ?? '', 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, error: 'ID không hợp lệ' });
    }

    try {
      await prisma.scanHistory.delete({ where: { id } });
      return res.status(200).json({ success: true, message: `Đã xoá bản ghi #${id}` });
    } catch (err) {
      console.error('[history DELETE]', err);
      return res.status(404).json({ success: false, error: 'Không tìm thấy bản ghi' });
    }
  }

  return res.status(405).json({ success: false, error: 'Phương thức không được hỗ trợ' });
}
