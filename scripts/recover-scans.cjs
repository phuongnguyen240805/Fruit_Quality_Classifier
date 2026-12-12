// Recover only abandoned processing reservations older than 15 minutes.
// Run on the application server after confirming the old worker has stopped.
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
async function main() {
  const stale = await db.scanHistory.findMany({ where: { processStatus: 'PROCESSING', createdAt: { lt: new Date(Date.now() - 15 * 60_000) } } });
  for (const scan of stale) {
    await db.$transaction(async tx => {
      if (!scan.batchId) return;
      const lock = await tx.batch.updateMany({ where: { id: scan.batchId, status: 'OPEN' }, data: { revision: { increment: 1 } } });
      if (!lock.count) return;
      const updated = await tx.scanHistory.updateMany({ where: { id: scan.id, processStatus: 'PROCESSING' }, data: { processStatus: 'FAILED' } });
      if (updated.count) await tx.batch.updateMany({ where: { id: scan.batchId, activeScans: { gt: 0 } }, data: { activeScans: { decrement: 1 } } });
    });
  }
  console.log('Stale reservations checked');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => db.$disconnect());
