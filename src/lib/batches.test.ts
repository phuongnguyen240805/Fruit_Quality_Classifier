/** @jest-environment node */
import type { ReviewedScan } from './batches';
import { batchStats, csvCell } from './batches';
import { validatePrediction } from './flaskClient';

function scan(
  id: number,
  status: string,
  qualityStatus: string,
  review?: { qualityStatus?: string; unsuitable?: boolean }
): ReviewedScan {
  return {
    id,
    processStatus: status,
    fruitType: 'apple',
    qualityStatus,
    reviews: review
      ? [{ fruitType: 'apple', unsuitable: false, ...review }]
      : [],
  } as unknown as ReviewedScan;
}

describe('Sample statistics', () => {
  it('uses latest confirmed labels and excludes unsuitable/unreviewed/failed samples from percentages', () => {
    const stats = batchStats(
      [
        scan(1, 'COMPLETED', 'fresh', { qualityStatus: 'rotten' }),
        scan(2, 'COMPLETED', 'fresh'),
        scan(3, 'COMPLETED', 'rotten', { unsuitable: true }),
        scan(4, 'FAILED', 'unknown'),
        scan(5, 'COMPLETED', 'fresh', { qualityStatus: 'fresh' }),
      ],
      20
    );
    expect(stats).toMatchObject({
      fresh: 1,
      rotten: 1,
      rottenPct: 50,
      corrected: 1,
      pendingReview: 1,
      unsuitable: 1,
      failed: 1,
      alert: true,
    });
  });

  it('does not call an empty sample set fresh', () => {
    expect(batchStats([], 20)).toMatchObject({ rottenPct: null, alert: false });
  });

  it('escapes spreadsheet formulas and CSV quotes', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('A,B')).toBe('"A,B"');
  });
});

const valid = {
  success: true,
  best_fruit: 'apple',
  best_fruit_confidence: 60,
  quality_status: 'fresh',
  quality_confidence: 80,
  fruit_predictions: { apple: 60, banana: 30, orange: 10 },
  quality_predictions: { fresh: 80, rotten: 20 },
  original_image: 'data:image/png;base64,eA==',
  heatmap_image: 'data:image/png;base64,eA==',
  heatmap_target: 'fresh',
  review_required: true,
  review_reasons: ['model_not_validated'],
  model_versions: { fruit: 'v1', quality: 'v1' },
  supported_fruits: ['apple', 'banana', 'orange'],
};

describe('AI response contract', () => {
  it('accepts actual three-class output without claiming five classes', () => {
    expect(validatePrediction(valid).supported_fruits).toHaveLength(3);
  });

  it.each([
    { best_fruit: 'mango' },
    { best_fruit_confidence: 95 },
    { quality_confidence: NaN },
    { heatmap_target: 'rotten' },
    { fruit_predictions: { apple: 120, banana: -30, orange: 10 } },
    { quality_predictions: { fresh: 80, rotten: 80 } },
  ])('rejects inconsistent results: %s', (override) => {
    expect(() => validatePrediction({ ...valid, ...override })).toThrow();
  });
});
