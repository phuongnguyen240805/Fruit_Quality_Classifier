// Workflow thresholds, not calibrated probabilities or a food safety certificate.
export function scanDecision(
  result: {
    best_fruit: string;
    best_fruit_confidence: number;
    quality_confidence: number;
    review_reasons: string[];
  },
  expectedFruit: string
) {
  const reasons = result.review_reasons.filter(
    (reason) => reason !== 'model_not_validated'
  );
  if (
    result.best_fruit !== expectedFruit &&
    !reasons.includes('expected_fruit_mismatch')
  )
    reasons.push('expected_fruit_mismatch');
  if (result.best_fruit_confidence < 90) reasons.push('low_fruit_score');
  if (result.quality_confidence < 80) reasons.push('low_quality_score');
  return { reviewRequired: reasons.length > 0, reviewReasons: reasons };
}
