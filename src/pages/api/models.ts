import type { NextApiRequest, NextApiResponse } from 'next';

import { apiError, requireUser } from '@/lib/auth';
import { getFlaskCapabilities } from '@/lib/flaskClient';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    await requireUser(req, res);
    if (req.method !== 'GET') return res.status(405).end();
    return res.json({ success: true, data: await getFlaskCapabilities() });
  } catch (error) {
    return apiError(res, error);
  }
}
