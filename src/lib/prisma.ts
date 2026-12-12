import { PrismaClient } from '@prisma/client';

const globalDatabase = globalThis as unknown as { fruitPrisma?: PrismaClient };
const prisma = globalDatabase.fruitPrisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalDatabase.fruitPrisma = prisma;
export default prisma;
