/**
 * pages/api/history/[id].ts — API Route lấy chi tiết một lần quét
 * ==================================================================
 * GET /api/history/5  → Trả về đầy đủ bản ghi kể cả ảnh gốc + heatmap
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';

interface ScanDetail {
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

interface SuccessResponse {
  success: true;
  data: ScanDetail;
}

interface ErrorResponse {
  success: false;
  error: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SuccessResponse | ErrorResponse>
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Chỉ hỗ trợ GET' });
  }

  const id = parseInt(req.query.id as string, 10);
  if (isNaN(id)) {
    return res.status(400).json({ success: false, error: 'ID không hợp lệ' });
  }

  try {
    const record = await prisma.scanHistory.findUnique({ where: { id } });
    if (!record) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy bản ghi' });
    }

    return res.status(200).json({
      success: true,
      data: {
        id: record.id,
        createdAt: record.createdAt.toISOString(),
        fruitType: record.fruitType,
        fruitConfidence: record.fruitConfidence,
        qualityStatus: record.qualityStatus,
        qualityConfidence: record.qualityConfidence,
        originalImage: record.originalImage,
        heatmapImage: record.heatmapImage,
        advice: record.advice,
        province: record.province,
        season: record.season,
        weather: record.weather,
        temperature: record.temperature,
        humidity: record.humidity,
      },
    });
  } catch (err) {
    console.error('[history/[id] GET]', err);
    return res.status(500).json({ success: false, error: 'Lỗi truy vấn DB' });
  }
}
