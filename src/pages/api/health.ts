/**
 * pages/api/health.ts — Health check cho toàn bộ hệ thống
 * =========================================================
 * GET /api/health → Kiểm tra DB + Flask AI có sẵn sàng không
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { checkFlaskHealth } from '@/lib/flaskClient';

interface HealthResponse {
  status: 'ok' | 'degraded' | 'error';
  services: {
    database: 'connected' | 'error';
    flaskAI: 'running' | 'unreachable';
  };
  timestamp: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<HealthResponse>
) {
  if (req.method !== 'GET') {
    return res.status(405).end();
  }

  // Kiểm tra DB và Flask song song để tiết kiệm thời gian
  const [dbOk, flaskOk] = await Promise.all([
    prisma.$queryRaw`SELECT 1`
      .then(() => true)
      .catch(() => false),
    checkFlaskHealth(),
  ]);

  const services: HealthResponse['services'] = {
    database: dbOk ? 'connected' : 'error',
    flaskAI: flaskOk ? 'running' : 'unreachable',
  };

  const allOk = dbOk && flaskOk;
  const anyOk = dbOk || flaskOk;

  const statusCode = allOk ? 200 : anyOk ? 207 : 503;

  return res.status(statusCode).json({
    status: allOk ? 'ok' : anyOk ? 'degraded' : 'error',
    services,
    timestamp: new Date().toISOString(),
  });
}
