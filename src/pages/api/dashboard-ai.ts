/**
 * pages/api/dashboard-ai.ts
 * =========================================================
 * POST /api/dashboard-ai
 * Body: { stats: DayStats }
 *
 * Gọi Gemini 1.5 Flash để phân tích dữ liệu tổng hợp trong ngày
 * và đưa ra khuyến nghị cải thiện chất lượng nông sản.
 *
 * Nếu không có GEMINI_API_KEY → tự động fallback sang Heuristics Engine.
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import type { DayStats } from './dashboard-stats';

const CROP_LABELS: Record<string, string> = {
  apple: 'Táo',
  banana: 'Chuối',
  orange: 'Cam',
  mango: 'Xoài',
  tomato: 'Cà chua',
  dragon_fruit: 'Thanh long',
  potato: 'Khoai tây',
  corn: 'Ngô ngọt',
};

function cropLabel(key: string) {
  return CROP_LABELS[key.toLowerCase()] ?? key;
}

/* ─── Soạn Prompt chuyên nghiệp gửi cho Gemini ─── */
function buildPrompt(stats: DayStats): string {
  const byCropStr = Object.entries(stats.byCrop)
    .map(([k, v]) => `  - ${cropLabel(k)}: ${v.fresh} tươi / ${v.rotten} hỏng`)
    .join('\n') || '  (Chưa có dữ liệu)';

  const bySeasonStr = Object.entries(stats.bySeason)
    .map(([k, v]) => `  - Vụ ${k}: ${v.fresh + v.rotten} mẫu (${v.rotten} hỏng)`)
    .join('\n') || '  (Chưa có dữ liệu)';

  const byProvinceStr = Object.entries(stats.byProvince)
    .slice(0, 5)
    .map(([k, v]) => `  - ${k}: ${v} mẫu`)
    .join('\n') || '  (Chưa có dữ liệu)';

  return `
Bạn là chuyên gia tư vấn nông nghiệp cao cấp tại Việt Nam với hơn 20 năm kinh nghiệm về kiểm soát chất lượng nông sản, bảo quản sau thu hoạch và phòng trừ dịch bệnh cây trồng.

Dưới đây là dữ liệu kiểm định chất lượng nông sản trong ngày ${stats.date} từ hệ thống AgriScan AI (sử dụng mạng nơ-ron tích chập CNN):

## KẾT QUẢ TỔNG HỢP NGÀY ${stats.date}
- **Tổng số mẫu kiểm định**: ${stats.total}
- **Tươi ngon**: ${stats.fresh} mẫu (${stats.freshPct}%)
- **Hư hỏng**: ${stats.rotten} mẫu (${stats.rottenPct}%)
- **Độ tin cậy trung bình AI**: ${stats.avgConfidence}%
- **Nhiệt độ môi trường trung bình**: ${stats.avgTemperature != null ? stats.avgTemperature + '°C' : 'Không có dữ liệu'}
- **Độ ẩm trung bình**: ${stats.avgHumidity != null ? stats.avgHumidity + '%' : 'Không có dữ liệu'}

## PHÂN BỐ THEO LOẠI NÔNG SẢN:
${byCropStr}

## PHÂN BỐ THEO MÙA VỤ:
${bySeasonStr}

## PHÂN BỐ THEO ĐỊA PHƯƠNG (TOP 5):
${byProvinceStr}

${stats.topRottenCrop ? `**Loại nông sản bị hỏng nhiều nhất trong ngày**: ${cropLabel(stats.topRottenCrop)}` : ''}

---

Hãy viết một **báo cáo phân tích chuyên sâu bằng tiếng Việt** cho nhà quản lý nông trại, bao gồm đúng 4 phần sau (dùng Markdown rõ ràng):

### 1. 🌿 Đánh Giá Tổng Quan Chất Lượng Ngày Hôm Nay
Nhận định về tình hình chất lượng nông sản trong ngày dựa trên tỉ lệ tươi/hỏng, nhiệt độ, độ ẩm. Đưa ra đánh giá mức độ nghiêm trọng (Tốt / Cần chú ý / Nghiêm trọng).

### 2. 🔬 Phân Tích Nguyên Nhân Gây Hư Hại
Dựa trên nhiệt độ (${stats.avgTemperature != null ? stats.avgTemperature + '°C' : 'không rõ'}), độ ẩm (${stats.avgHumidity != null ? stats.avgHumidity + '%' : 'không rõ'}), loại nông sản và mùa vụ để chỉ ra nguyên nhân cụ thể (bệnh thối rữa, nấm mốc, sâu đục, côn trùng, vận chuyển, nhiệt độ lưu kho,...).

### 3. 🛡️ Khuyến Nghị Hành Động Ngay Lập Tức (Tuần này)
Ít nhất 4-5 biện pháp cụ thể, thực tế và chi tiết nhất có thể về: điều chỉnh kho lạnh, kiểm soát ẩm độ, phân loại và loại bỏ mẫu hỏng, xử lý sau thu hoạch. Phù hợp với điều kiện Việt Nam.

### 4. 📈 Định Hướng Cải Thiện Dài Hạn
2-3 chiến lược dài hạn về canh tác, chuẩn hóa thu hoạch, đầu tư công nghệ bảo quản để giảm tỉ lệ hỏng xuống dưới 10% trong tương lai.

Lưu ý: Viết bằng tiếng Việt chuyên nghiệp, ngắn gọn súc tích, ưu tiên hành động cụ thể hơn lý thuyết.
`.trim();
}

/* ─── Heuristics Engine (fallback khi không có Gemini) ─── */
function generateHeuristicReport(stats: DayStats): string {
  const severity = stats.rottenPct >= 50 ? '🔴 NGHIÊM TRỌNG' : stats.rottenPct >= 25 ? '🟡 CẦN CHÚ Ý' : '🟢 TỐT';
  const topCrop = stats.topRottenCrop ? cropLabel(stats.topRottenCrop) : 'không xác định';
  const tempWarning = stats.avgTemperature != null && stats.avgTemperature > 30
    ? `Nhiệt độ trung bình ${stats.avgTemperature}°C **vượt ngưỡng an toàn** cho hầu hết nông sản. Nhiệt độ cao thúc đẩy sự phát triển của vi khuẩn và nấm mốc nhanh gấp 2-3 lần.`
    : stats.avgTemperature != null
    ? `Nhiệt độ trung bình ${stats.avgTemperature}°C ở mức chấp nhận được.`
    : 'Không có dữ liệu nhiệt độ.';

  const humidWarning = stats.avgHumidity != null && stats.avgHumidity > 85
    ? `Độ ẩm ${stats.avgHumidity}% **quá cao**, tạo môi trường lý tưởng cho nấm mốc phát triển, đặc biệt bệnh thán thư, sương mai và thối cuống.`
    : stats.avgHumidity != null
    ? `Độ ẩm ${stats.avgHumidity}% ở ngưỡng kiểm soát được.`
    : 'Không có dữ liệu độ ẩm.';

  return `
### 1. 🌿 Đánh Giá Tổng Quan Chất Lượng Ngày ${stats.date}

Mức độ đánh giá: **${severity}**

Trong ngày hôm nay, hệ thống AgriScan AI đã kiểm định **${stats.total} mẫu nông sản**. Kết quả cho thấy tỉ lệ tươi ngon đạt **${stats.freshPct}%** (${stats.fresh} mẫu) và tỉ lệ hư hỏng là **${stats.rottenPct}%** (${stats.rotten} mẫu).

${stats.rottenPct >= 50 ? '⚠️ Tỉ lệ hư hỏng vượt ngưỡng nghiêm trọng (>50%). Cần hành động khẩn cấp ngay hôm nay để ngăn chặn thiệt hại kinh tế lớn.' : stats.rottenPct >= 25 ? '⚠️ Tỉ lệ hư hỏng ở mức đáng lo ngại (25-50%). Cần tăng cường kiểm tra và điều chỉnh quy trình bảo quản.' : '✅ Tỉ lệ hư hỏng ở mức kiểm soát được. Tiếp tục duy trì quy trình hiện tại và theo dõi chặt chẽ.'}

---

### 2. 🔬 Phân Tích Nguyên Nhân Gây Hư Hại

${tempWarning}

${humidWarning}

**Nguyên nhân theo loại nông sản phổ biến:**
- Nông sản bị hỏng nhiều nhất trong ngày là **${topCrop}**.
${topCrop === 'Chuối' ? '- Chuối dễ bị tổn thương cơ học, nứt vỏ sau thu hoạch → vi khuẩn xâm nhập gây thối nhũn nhanh ở nhiệt độ cao.' : ''}
${topCrop === 'Táo' ? '- Táo dễ bị bệnh thối hạch do nấm *Monilinia* và đốm đen *Alternaria* khi ẩm độ cao > 80%.' : ''}
${topCrop === 'Cam' ? '- Cam hay bị bệnh thối cuống xanh do nấm *Penicillium digitatum* và *P. italicum* khi kho lạnh không đạt chuẩn.' : ''}
${topCrop === 'Xoài' ? '- Xoài bị bệnh thán thư (*Colletotrichum gloeosporioides*) là nguyên nhân hư hỏng số 1 trong điều kiện mưa nhiều và ẩm cao.' : ''}
${topCrop === 'Cà chua' ? '- Cà chua nhạy cảm với vết thương cơ học và nhanh chín, hỏng khi nhiệt độ bảo quản > 25°C.' : ''}
- Nguyên nhân phổ biến khác: thu hoạch không đúng độ chín, vận chuyển gây dập, kho bảo quản không đảm bảo nhiệt độ và độ ẩm chuẩn.

---

### 3. 🛡️ Khuyến Nghị Hành Động Ngay Lập Tức (Tuần này)

1. **Phân loại và cách ly ngay**: Đưa toàn bộ lô hàng hư hỏng ra khỏi khu vực bảo quản để tránh lây lan sang các mẫu tươi còn lại.
2. **Kiểm soát nhiệt độ kho lạnh**: ${stats.avgTemperature != null && stats.avgTemperature > 28 ? `Nhiệt độ đang ở mức ${stats.avgTemperature}°C, hãy hạ xuống ngưỡng tối ưu 2-8°C tùy loại quả.` : 'Duy trì nhiệt độ kho bảo quản ở mức 2-8°C tùy loại nông sản.'}
3. **Kiểm soát độ ẩm**: ${stats.avgHumidity != null && stats.avgHumidity > 85 ? `Độ ẩm đang ở ${stats.avgHumidity}%, cần bật hệ thống hút ẩm để giữ dưới 85%.` : 'Duy trì độ ẩm kho 80-85% cho rau quả tươi.'}
4. **Tăng tần suất kiểm định AI**: Thực hiện quét CNN tối thiểu 2 lần/ngày (sáng và chiều) thay vì 1 lần để phát hiện sớm hư hỏng.
5. **Xử lý bề mặt nông sản**: Áp dụng dung dịch natri bicarbonate 1% hoặc nước ozone để làm sạch bề mặt quả trước khi nhập kho.

---

### 4. 📈 Định Hướng Cải Thiện Dài Hạn

1. **Đầu tư kho lạnh thông minh (Cold Chain)**: Lắp đặt hệ thống cảm biến IoT nhiệt độ-độ ẩm tự động kết hợp cảnh báo qua điện thoại khi thông số vượt ngưỡng an toàn, giúp giảm 40-60% tỉ lệ hỏng trong khâu bảo quản.
2. **Chuẩn hóa quy trình thu hoạch**: Xây dựng SOP (Quy trình chuẩn) thu hoạch đúng độ chín sinh lý, thời điểm thu hoạch tối ưu (sáng sớm), và đóng gói bảo vệ cơ học để giảm tỉ lệ dập nát từ 30% xuống dưới 10%.
3. **Tích hợp dữ liệu thời tiết thực**: Kết hợp dữ liệu thời tiết theo thời gian thực (API thời tiết) vào hệ thống AgriScan AI để dự báo nguy cơ hư hỏng theo mùa và cảnh báo sớm trước các đợt nóng ẩm bất thường.

---
*Báo cáo được tạo bởi AgriScan AI Heuristics Engine (Phân tích chuyên gia nông nghiệp dựa trên quy tắc).*
*Để nhận phân tích sâu hơn từ Gemini AI, vui lòng cấu hình biến môi trường \`GEMINI_API_KEY\`.*
  `.trim();
}

/* ─── Main Handler ─── */
interface RequestBody { stats: DayStats }
interface AiResponse { success: true; report: string; source: 'gemini' | 'heuristics' }
interface AiError { success: false; error: string }

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<AiResponse | AiError>
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const { stats } = req.body as RequestBody;
  if (!stats) {
    return res.status(400).json({ success: false, error: 'Thiếu dữ liệu stats' });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  // ── Nếu không có API Key → dùng Heuristics Engine ──
  if (!apiKey || apiKey.trim() === '' || apiKey === 'your_gemini_api_key_here') {
    const report = generateHeuristicReport(stats);
    return res.status(200).json({ success: true, report, source: 'heuristics' });
  }

  // ── Gọi Gemini API ──
  const prompt = buildPrompt(stats);
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

  try {
    const geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      }),
    });

    if (!geminiRes.ok) {
      const errData = await geminiRes.text();
      console.error('[dashboard-ai] Gemini error:', errData);
      // Fallback sang heuristics nếu Gemini lỗi
      const report = generateHeuristicReport(stats);
      return res.status(200).json({ success: true, report, source: 'heuristics' });
    }

    const geminiData = await geminiRes.json();
    const text: string =
      geminiData?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

    if (!text) {
      const report = generateHeuristicReport(stats);
      return res.status(200).json({ success: true, report, source: 'heuristics' });
    }

    return res.status(200).json({ success: true, report: text, source: 'gemini' });
  } catch (err) {
    console.error('[dashboard-ai] Fetch error:', err);
    // Fallback an toàn
    const report = generateHeuristicReport(stats);
    return res.status(200).json({ success: true, report, source: 'heuristics' });
  }
}
