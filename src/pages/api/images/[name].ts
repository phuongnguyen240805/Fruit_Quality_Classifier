import { promises as fs } from 'fs';
import type { NextApiRequest, NextApiResponse } from 'next';
import path from 'path';

import { apiError, HttpError, ownerFilter, requireUser } from '@/lib/auth';
import { IMAGE_DIR } from '@/lib/images';
import prisma from '@/lib/prisma';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await requireUser(req, res);
    if (req.method !== 'GET') return res.status(405).end();
    const { name } = req.query;
    if (typeof name !== 'string' || !/^[a-f0-9-]{36}\.png$/.test(name))
      throw new HttpError(404, 'Không tìm thấy ảnh');
    const url = `/api/images/${name}`;
    const record = await prisma.scanHistory.findFirst({
      where: {
        ...ownerFilter(user),
        OR: [{ originalImage: url }, { heatmapImage: url }],
      },
      select: { id: true },
    });
    if (!record) throw new HttpError(404, 'Không tìm thấy ảnh');
    const image = await fs.readFile(path.join(IMAGE_DIR, name));
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(image);
  } catch (error) {
    return apiError(res, error);
  }
}
