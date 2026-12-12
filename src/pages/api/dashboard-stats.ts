/**
 * pages/api/dashboard-stats.ts
 * =========================================================
 * GET /api/dashboard-stats?date=YYYY-MM-DD
 * Trả về toàn bộ thống kê quét trong ngày được chọn từ MySQL.
 * date mặc định = ngày hôm nay (múi giờ UTC+7 Việt Nam).
 */

import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, ownerFilter, requireUser } from '@/lib/auth';
import prisma from '@/lib/prisma';

export interface CropStat {
  fresh: number;
  rotten: number;
}

export interface DayStats {
  date: string; // YYYY-MM-DD
  total: number;
  fresh: number;
  rotten: number;
  freshPct: number; // 0-100
  rottenPct: number; // 0-100
  avgConfidence: number;
  avgTemperature: number | null;
  avgHumidity: number | null;
  byCrop: Record<string, CropStat>;
  bySeason: Record<string, CropStat>;
  byProvince: Record<string, number>;
  topRottenCrop: string | null; // loại quả hỏng nhiều nhất
  topProvince: string | null;
  recentScans: {
    id: number;
    fruitType: string;
    qualityStatus: string;
    qualityConfidence: number;
    createdAt: string;
    province: string | null;
    weather: string | null;
    temperature: number | null;
    humidity: number | null;
  }[];
}

interface ErrorRes {
  success: false;
  error: string;
}
interface SuccessRes {
  success: true;
  data: DayStats;
}

function toVNDateBounds(dateStr: string): { start: Date; end: Date } {
  // Chuyển YYYY-MM-DD sang UTC+7 range (00:00 – 23:59:59.999 theo VN time)
  const [year, month, day] = dateStr.split('-').map(Number);
  const start = new Date(Date.UTC(year!, month! - 1, day!, 0 - 7, 0, 0, 0)); // 00:00 VN = 17:00 UTC ngày trước
  const end = new Date(Date.UTC(year!, month! - 1, day!, 24 - 7, 0, 0, -1)); // 23:59:59.999 VN
  return { start, end };
}

function todayVN(): string {
  const now = new Date();
  // Offset +7
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.toISOString().slice(0, 10);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SuccessRes | ErrorRes>
) {
  let user: Awaited<ReturnType<typeof requireUser>>;
  try {
    user = await requireUser(req, res);
  } catch (error) {
    return apiError(res, error);
  }
  if (req.method !== 'GET') {
    return res
      .status(405)
      .json({ success: false, error: 'Method not allowed' });
  }

  const rawDate = (req.query.date as string) || todayVN();

  // Validate format YYYY-MM-DD
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(rawDate) ||
    !Number.isFinite(Date.parse(rawDate)) ||
    new Date(rawDate).toISOString().slice(0, 10) !== rawDate
  ) {
    return res.status(400).json({
      success: false,
      error: 'Định dạng date không hợp lệ. Vui lòng dùng YYYY-MM-DD.',
    });
  }

  const { start, end } = toVNDateBounds(rawDate);

  try {
    const records = await prisma.scanHistory.findMany({
      where: {
        ...ownerFilter(user),
        processStatus: 'COMPLETED',
        createdAt: { gte: start, lte: end },
      },
      select: {
        id: true,
        createdAt: true,
        fruitType: true,
        fruitConfidence: true,
        qualityStatus: true,
        qualityConfidence: true,
        province: true,
        season: true,
        weather: true,
        temperature: true,
        humidity: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const total = records.length;
    const fresh = records.filter((r) => r.qualityStatus === 'fresh').length;
    const rotten = records.filter((r) => r.qualityStatus === 'rotten').length;
    const freshPct = total ? parseFloat(((fresh / total) * 100).toFixed(1)) : 0;
    const rottenPct = total
      ? parseFloat(((rotten / total) * 100).toFixed(1))
      : 0;

    const avgConfidence = total
      ? parseFloat(
          (
            records.reduce((s, r) => s + r.qualityConfidence, 0) / total
          ).toFixed(1)
        )
      : 0;

    const temps = records
      .filter((r) => r.temperature != null)
      .map((r) => r.temperature!);
    const humids = records
      .filter((r) => r.humidity != null)
      .map((r) => r.humidity!);
    const avgTemperature = temps.length
      ? parseFloat((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1))
      : null;
    const avgHumidity = humids.length
      ? parseFloat(
          (humids.reduce((a, b) => a + b, 0) / humids.length).toFixed(1)
        )
      : null;

    // Phân bố theo loại quả
    const byCrop: Record<string, CropStat> = {};
    records.forEach((r) => {
      const k = r.fruitType.toLowerCase();
      if (!byCrop[k]) byCrop[k] = { fresh: 0, rotten: 0 };
      if (r.qualityStatus === 'fresh') byCrop[k]!.fresh += 1;
      else byCrop[k]!.rotten += 1;
    });

    // Phân bố theo mùa vụ
    const bySeason: Record<string, CropStat> = {};
    records.forEach((r) => {
      const k = r.season ?? 'Không rõ';
      if (!bySeason[k]) bySeason[k] = { fresh: 0, rotten: 0 };
      if (r.qualityStatus === 'fresh') bySeason[k]!.fresh += 1;
      else bySeason[k]!.rotten += 1;
    });

    // Phân bố theo tỉnh thành
    const byProvince: Record<string, number> = {};
    records.forEach((r) => {
      const k = r.province ?? 'Không rõ';
      byProvince[k] = (byProvince[k] ?? 0) + 1;
    });

    // Loại quả hỏng nhiều nhất
    let topRottenCrop: string | null = null;
    let maxRotten = 0;
    Object.entries(byCrop).forEach(([crop, stat]) => {
      if (stat.rotten > maxRotten) {
        maxRotten = stat.rotten;
        topRottenCrop = crop;
      }
    });

    // Tỉnh thành nhiều nhất
    let topProvince: string | null = null;
    let maxProv = 0;
    Object.entries(byProvince).forEach(([prov, cnt]) => {
      if (cnt > maxProv) {
        maxProv = cnt;
        topProvince = prov;
      }
    });

    // Recent scans (tối đa 10 mẫu gần nhất)
    const recentScans = records.slice(0, 10).map((r) => ({
      id: r.id,
      fruitType: r.fruitType,
      qualityStatus: r.qualityStatus,
      qualityConfidence: r.qualityConfidence,
      createdAt: r.createdAt.toISOString(),
      province: r.province,
      weather: r.weather,
      temperature: r.temperature,
      humidity: r.humidity,
    }));

    const data: DayStats = {
      date: rawDate,
      total,
      fresh,
      rotten,
      freshPct,
      rottenPct,
      avgConfidence,
      avgTemperature,
      avgHumidity,
      byCrop,
      bySeason,
      byProvince,
      topRottenCrop,
      topProvince,
      recentScans,
    };

    return res.status(200).json({ success: true, data });
  } catch (err) {
    console.error('[dashboard-stats]', err);
    return res
      .status(500)
      .json({ success: false, error: 'Lỗi truy vấn database' });
  }
}
