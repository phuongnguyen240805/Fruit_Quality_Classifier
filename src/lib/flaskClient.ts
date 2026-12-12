import { isFruit } from './domain';

export interface FlaskPredictResponse {
  success: true;
  best_fruit: string;
  best_fruit_confidence: number;
  quality_status: 'fresh' | 'rotten';
  quality_confidence: number;
  fruit_predictions: Record<string, number>;
  quality_predictions: { fresh: number; rotten: number };
  original_image: string;
  heatmap_image: string;
  heatmap_target: string;
  review_required: boolean;
  review_reasons: string[];
  model_versions: { fruit: string; quality: string };
  supported_fruits: string[];
}
export interface ModelCapabilities {
  supported_fruits: string[];
  quality_supported_fruits: string[];
  model_versions: { fruit: string; quality: string };
  review_required: boolean;
}
const FLASK_BASE_URL = process.env.FLASK_API_URL || 'http://localhost:5000';
const probability = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 100;
export function validatePrediction(value: unknown): FlaskPredictResponse {
  const data = value as FlaskPredictResponse;
  if (
    !data ||
    data.success !== true ||
    !isFruit(data.best_fruit) ||
    !probability(data.best_fruit_confidence) ||
    !['fresh', 'rotten'].includes(data.quality_status) ||
    !probability(data.quality_confidence) ||
    !data.fruit_predictions ||
    !data.quality_predictions ||
    !Array.isArray(data.supported_fruits) ||
    !data.supported_fruits.length ||
    !data.supported_fruits.every(isFruit) ||
    new Set(data.supported_fruits).size !== data.supported_fruits.length ||
    !data.supported_fruits.includes(data.best_fruit) ||
    typeof data.review_required !== 'boolean' ||
    !Array.isArray(data.review_reasons) ||
    !data.review_reasons.every((x) => typeof x === 'string') ||
    !data.model_versions ||
    typeof data.model_versions.fruit !== 'string' ||
    typeof data.model_versions.quality !== 'string' ||
    !data.model_versions.fruit ||
    !data.model_versions.quality ||
    data.model_versions.fruit.length > 100 ||
    data.model_versions.quality.length > 100 ||
    typeof data.original_image !== 'string' ||
    typeof data.heatmap_image !== 'string' ||
    !data.original_image.startsWith('data:image/png;base64,') ||
    !data.heatmap_image.startsWith('data:image/png;base64,') ||
    data.heatmap_target !== data.quality_status
  )
    throw new Error('Phản hồi AI không đúng hợp đồng');
  const entries = Object.entries(data.fruit_predictions);
  const qualities = data.quality_predictions;
  if (
    entries.length !== data.supported_fruits.length ||
    entries.some(
      ([key, score]) =>
        !data.supported_fruits.includes(key) || !probability(score)
    ) ||
    Math.abs(entries.reduce((sum, [, score]) => sum + score, 0) - 100) > 0.1 ||
    !probability(qualities.fresh) ||
    !probability(qualities.rotten) ||
    Math.abs(qualities.fresh + qualities.rotten - 100) > 0.1 ||
    data.best_fruit_confidence !== data.fruit_predictions[data.best_fruit] ||
    entries.some(([, score]) => score > data.best_fruit_confidence) ||
    data.quality_confidence !== qualities[data.quality_status] ||
    data.quality_confidence < Math.max(qualities.fresh, qualities.rotten)
  )
    throw new Error('Điểm dự đoán AI không hợp lệ');
  return data;
}
export async function callFlaskPredict(
  imageBuffer: Buffer,
  filename: string,
  mimeType: string,
  cropType?: string
): Promise<FlaskPredictResponse> {
  const formData = new FormData();
  formData.append(
    'file',
    new Blob([imageBuffer], { type: mimeType }),
    filename
  );
  formData.append('crop_type', cropType || 'auto');
  const response = await fetch(`${FLASK_BASE_URL}/api/predict`, {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(60_000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'AI không sẵn sàng');
  return validatePrediction(data);
}
export async function getFlaskCapabilities(): Promise<ModelCapabilities> {
  const response = await fetch(`${FLASK_BASE_URL}/api/health`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('AI không sẵn sàng');
  const data = await response.json();
  if (
    data.status !== 'ok' ||
    data.models_loaded !== true ||
    !Array.isArray(data.supported_fruits) ||
    !data.supported_fruits.length ||
    !data.supported_fruits.every(isFruit) ||
    !Array.isArray(data.quality_supported_fruits) ||
    !data.quality_supported_fruits.every(isFruit)
  )
    throw new Error('Cấu hình AI không hợp lệ');
  return data;
}
export async function checkFlaskHealth(): Promise<boolean> {
  try {
    await getFlaskCapabilities();
    return true;
  } catch {
    return false;
  }
}
