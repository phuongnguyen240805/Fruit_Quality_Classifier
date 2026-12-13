import { batchStats } from './batches';
import { scanDecision } from './scanDecision';

const result = {
  best_fruit: 'apple',
  best_fruit_confidence: 90,
  quality_confidence: 80,
  review_reasons: ['model_not_validated'],
};

it('uses matching strong AI results without demanding per-image confirmation', () => {
  expect(scanDecision(result, 'apple')).toEqual({
    reviewRequired: false,
    reviewReasons: [],
  });
});

it.each([
  [{ ...result, best_fruit_confidence: 89.9 }, 'apple', 'low_fruit_score'],
  [{ ...result, quality_confidence: 79.9 }, 'apple', 'low_quality_score'],
  [result, 'mango', 'expected_fruit_mismatch'],
  [
    { ...result, review_reasons: ['unknown_warning'] },
    'apple',
    'unknown_warning',
  ],
])(
  'keeps uncertain and mismatched samples in review',
  (input, expected, reason) => {
    expect(
      scanDecision(input as typeof result, expected as string)
    ).toMatchObject({
      reviewRequired: true,
      reviewReasons: expect.arrayContaining([reason]),
    });
  }
);

it('counts automatic results, excludes pending ones, and prioritizes manual corrections', () => {
  const base = {
    processStatus: 'COMPLETED',
    fruitType: 'apple',
    qualityStatus: 'fresh',
    reviewRequired: false,
    reviews: [],
  };
  expect(
    batchStats(
      [
        base,
        { ...base, reviewRequired: true },
        {
          ...base,
          reviews: [
            { fruitType: 'apple', qualityStatus: 'rotten', unsuitable: false },
          ],
        },
        {
          ...base,
          reviews: [{ fruitType: null, qualityStatus: null, unsuitable: true }],
        },
        { ...base, processStatus: 'FAILED' },
      ],
      20
    )
  ).toMatchObject({
    automatic: 1,
    reviewed: 2,
    pendingReview: 1,
    fresh: 1,
    rotten: 1,
    rottenPct: 50,
    unsuitable: 1,
    corrected: 1,
  });
});
