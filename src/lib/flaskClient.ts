/**
 * lib/flaskClient.ts — Client gọi Flask AI Backend
 * ==================================================
 * Đóng gói toàn bộ logic gọi Flask vào một chỗ:
 * - Tự động lấy URL từ biến môi trường
 * - Xử lý lỗi nhất quán
 * - Kiểu dữ liệu TypeScript rõ ràng
 */

export interface FruitPredictions {
  apple: number;
  banana: number;
  orange: number;
  [key: string]: number;
}

export interface QualityPredictions {
  fresh: number;
  rotten: number;
}

export interface FlaskPredictResponse {
  success: boolean;
  best_fruit: string;
  best_fruit_confidence: number;
  quality_status: string;
  quality_confidence: number;
  fruit_predictions: FruitPredictions;
  quality_predictions: QualityPredictions;
  original_image: string;   // "data:image/png;base64,..."
  heatmap_image: string;    // "data:image/png;base64,..."
  error?: string;
}

const FLASK_BASE_URL =
  process.env.FLASK_API_URL ?? 'http://localhost:5000';

/**
 * Gửi ảnh dưới dạng FormData đến Flask /api/predict
 * Trả về kết quả phân tích + Grad-CAM heatmap
 */
export async function callFlaskPredict(
  imageBuffer: Buffer,
  filename: string,
  mimeType: string,
  cropType?: string
): Promise<FlaskPredictResponse> {
  const formData = new FormData();
  const blob = new Blob([imageBuffer], { type: mimeType });
  formData.append('file', blob, filename);
  if (cropType) {
    formData.append('crop_type', cropType);
  }

  const response = await fetch(`${FLASK_BASE_URL}/api/predict`, {
    method: 'POST',
    body: formData,
    // Timeout 60s vì TensorFlow cần thời gian khởi tạo lần đầu
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Flask API trả về lỗi ${response.status}: ${text.slice(0, 200)}`
    );
  }

  const data = (await response.json()) as FlaskPredictResponse;

  if (!data.success) {
    throw new Error(data.error ?? 'Flask trả về lỗi không xác định');
  }

  return data;
}

/**
 * Kiểm tra Flask AI backend có đang chạy không
 */
export async function checkFlaskHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${FLASK_BASE_URL}/api/health`, {
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
