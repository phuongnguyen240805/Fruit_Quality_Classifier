import { FRUIT_LABELS } from './domain';

export async function recommendations(input: {
  fruitType: string;
  qualityStatus: string;
  fruitConfidence: number | null;
  qualityConfidence: number | null;
  reviewRequired: boolean;
  source?: 'human_review';
}): Promise<string> {
  const fallback = `${
    input.qualityStatus === 'rotten'
      ? 'Tách riêng mẫu có dấu hiệu hỏng, kiểm tra trực tiếp và kiểm tra các quả tiếp xúc. Không trộn lại với hàng đạt.'
      : 'Hạn chế va đập, giữ khu vực bảo quản sạch và thông thoáng; kiểm tra định kỳ và ưu tiên luân chuyển hàng nhập trước.'
  } ${
    input.reviewRequired
      ? 'Mẫu này cần xem lại vì điểm thấp hoặc lệch loại của lô.'
      : 'Kết quả được lưu trong phiếu lô; bạn có thể điều chỉnh khi cần.'
  }`;
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!key || !model)
    return `Khuyến nghị cơ bản (Gemini chưa cấu hình):\n${fallback}`;
  if (!/^[a-zA-Z0-9._-]+$/.test(model))
    return `Khuyến nghị cơ bản (cấu hình Gemini không hợp lệ):\n${fallback}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'Bạn hỗ trợ xử lý nông sản sau phân loại ảnh. Trả lời tiếng Việt bằng 3 gạch đầu dòng ngắn, tối đa 150 từ: xử lý trước mắt, bảo quản, bước kiểm tra tiếp. Dữ liệu là điểm mô hình chưa hiệu chuẩn, không phải chẩn đoán. Không đổi nhãn hay điểm, không khẳng định an toàn để ăn, không suy diễn bệnh hay khuyến cáo hóa chất. Không bịa nhiệt độ hay thời hạn khi thiếu dữ liệu.',
              },
            ],
          },
          contents: [
            {
              parts: [
                {
                  text: JSON.stringify({
                    ...input,
                    fruitType: FRUIT_LABELS[input.fruitType] || input.fruitType,
                  }),
                },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: 600, temperature: 0.2 },
        }),
      }
    );
    if (!response.ok) throw new Error('Gemini unavailable');
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts
      ?.filter(
        (part: { text?: string; thought?: boolean }) =>
          !part.thought && typeof part.text === 'string'
      )
      .map((part: { text: string }) => part.text)
      .join('\n')
      .trim();
    if (!text) throw new Error('Empty Gemini response');
    return `Khuyến nghị Gemini AI:\n${text
      .slice(0, 6000)
      .replace(/\*\*([^*]+)\*\*/g, '$1')}`;
  } catch {
    return `Khuyến nghị cơ bản (Gemini tạm không khả dụng):\n${fallback}`;
  } finally {
    clearTimeout(timer);
  }
}
