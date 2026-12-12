import type { ScanHistory, ScanReview } from '@prisma/client';

export type ReviewedScan = ScanHistory & { reviews: ScanReview[] };
export function batchStats(
  scans: {
    processStatus: string;
    fruitType: string;
    qualityStatus: string;
    reviews: {
      fruitType: string | null;
      qualityStatus: string | null;
      unsuitable: boolean;
    }[];
  }[],
  threshold: number
) {
  const complete = scans.filter((scan) => scan.processStatus === 'COMPLETED');
  const reviewed = complete.filter((scan) => scan.reviews.length > 0);
  const valid = reviewed.filter((scan) => !scan.reviews[0]!.unsuitable);
  const fresh = valid.filter(
    (scan) => scan.reviews[0]!.qualityStatus === 'fresh'
  ).length;
  const rotten = valid.filter(
    (scan) => scan.reviews[0]!.qualityStatus === 'rotten'
  ).length;
  const rottenPct = valid.length
    ? Math.round((rotten / valid.length) * 1000) / 10
    : null;
  const corrected = valid.filter(
    (scan) =>
      scan.fruitType !== scan.reviews[0]!.fruitType ||
      scan.qualityStatus !== scan.reviews[0]!.qualityStatus
  ).length;
  return {
    total: scans.length,
    completed: complete.length,
    reviewed: reviewed.length,
    pendingReview: complete.length - reviewed.length,
    unsuitable: reviewed.length - valid.length,
    failed: scans.filter((scan) => scan.processStatus === 'FAILED').length,
    processing: scans.filter((scan) => scan.processStatus === 'PROCESSING')
      .length,
    fresh,
    rotten,
    rottenPct,
    corrected,
    alert: rottenPct !== null && rottenPct > threshold,
  };
}
export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
