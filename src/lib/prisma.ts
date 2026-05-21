/**
 * lib/prisma.ts — Singleton Prisma Client
 * ========================================
 * Trong development, Next.js hot-reload tạo ra nhiều instance Prisma
 * gây cạn kiệt connection pool. Pattern này giải quyết vấn đề đó.
 */

import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

const prisma = global.__prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  global.__prisma = prisma;
}

export default prisma;
