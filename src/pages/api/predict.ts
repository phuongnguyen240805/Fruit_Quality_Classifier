/**
 * pages/api/predict.ts — API Route chính cho dự báo chất lượng nông sản
 * ========================================================================
 * Luồng hoạt động:
 *   1. Nhận ảnh upload từ Frontend (multipart/form-data)
 *   2. Proxy sang Flask AI backend → nhận kết quả + Grad-CAM
 *   3. Lưu kết quả vào MySQL qua Prisma (bảng ScanHistory)
 *   4. Trả về JSON kết quả cho Frontend
 *
 * Endpoint: POST /api/predict
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import formidable, { type File as FormidableFile } from 'formidable';
import fs from 'fs';
import path from 'path';
import prisma from '@/lib/prisma';
import { callFlaskPredict } from '@/lib/flaskClient';
import type { FlaskPredictResponse } from '@/lib/flaskClient';

// Tắt body parser mặc định của Next.js để formidable xử lý multipart
export const config = {
  api: {
    bodyParser: false,
  },
};

// Thư mục tạm chứa ảnh upload (tự động tạo nếu chưa có)
const UPLOAD_DIR = path.join(process.cwd(), 'tmp', 'uploads');

export interface PredictSuccessResponse {
  success: true;
  scanId: number;          // ID bản ghi trong DB
  fruitType: string;
  fruitConfidence: number;
  qualityStatus: string;
  qualityConfidence: number;
  fruitPredictions: Record<string, number>;
  qualityPredictions: { fresh: number; rotten: number };
  originalImage: string;   // base64
  heatmapImage: string;    // base64 Grad-CAM
  createdAt: string;
  advice?: string;
  province?: string;
  season?: string;
  weather?: string;
  temperature?: number;
  humidity?: number;
}

export interface PredictErrorResponse {
  success: false;
  error: string;
}

type ApiResponse = PredictSuccessResponse | PredictErrorResponse;

/**
 * Tạo lời khuyên nông nghiệp thông minh dựa trên kết quả phân tích AI và bối cảnh
 */
function generateAdvice(
  fruitType: string,
  qualityStatus: string,
  province: string,
  season: string,
  weather: string
): string {
  const f = fruitType.toLowerCase();
  const q = qualityStatus.toLowerCase();
  const prov = province && province !== 'auto' ? province : 'Khu vực quét';
  const sea = season && season !== 'auto' ? `mùa ${season}` : 'mùa vụ hiện tại';
  const weath = weather && weather !== 'auto' ? weather.toLowerCase() : 'thời tiết thường nhật';

  if (q === 'fresh') {
    switch (f) {
      case 'banana':
        return `🌿 **Khuyên dùng từ chuyên gia AgriScan AI:** Chuối của bạn ở ${prov} đạt chất lượng Grade A (Tươi ngon). \n- **Bảo quản:** Nên lưu trữ ở nhiệt độ 13-15°C, độ ẩm 85%. Tránh bảo quản chung với táo/cà chua để hạn chế khí ethylene làm chín nhanh.\n- **Vận chuyển:** Bọc bằng túi giấy kraft đục lỗ để tránh hấp hơi trong ${sea}.`;
      case 'apple':
        return `🍎 **Khuyên dùng từ chuyên gia AgriScan AI:** Táo đạt độ tươi ngon xuất sắc tại ${prov}.\n- **Bảo quản:** Giữ trong ngăn mát tủ lạnh (2-4°C) để duy trì độ giòn ngọt lên tới 3 tuần.\n- **Lưu ý:** Loại bỏ bất kỳ quả dập nào trước khi xếp kho để tránh lây nhiễm nấm mốc trong điều kiện ${weath}.`;
      case 'orange':
        return `🍊 **Khuyên dùng từ chuyên gia AgriScan AI:** Cam tươi đạt tiêu chuẩn xuất khẩu.\n- **Bảo quản:** Để nơi thoáng mát hoặc kho lạnh 5-8°C. Tránh ánh nắng trực tiếp.\n- **Dinh dưỡng:** Hàm lượng vitamin C đạt mức cao nhất. Rất thích hợp để chế biến nước ép hoặc đóng gói trong ${sea}.`;
      case 'mango':
        return `🥭 **Khuyên dùng từ chuyên gia AgriScan AI:** Xoài tươi chín đều, chất lượng xuất sắc tại ${prov}.\n- **Bảo quản:** Bảo quản nhiệt độ phòng nếu cần chín thêm. Nếu đã chín, giữ ở 10-12°C. Tránh để dưới 8°C gây tổn thương nhiệt lạnh.\n- **Khuyến nghị:** Thích hợp thu hoạch vào sáng sớm khi thời tiết ${weath} mát mẻ.`;
      case 'tomato':
        return `🍅 **Khuyên dùng từ chuyên gia AgriScan AI:** Cà chua tươi căng mọng đạt chuẩn.\n- **Bảo quản:** Không nên để tủ lạnh khi chưa chín hoàn toàn vì sẽ làm mất hương vị. Giữ ở nhiệt độ phòng 18-20°C.\n- **Thị trường:** Thích hợp phân phối ngay trong ${sea} để có giá tốt nhất.`;
      case 'dragon_fruit':
        return `🌵 **Khuyên dùng từ chuyên gia AgriScan AI:** Thanh long ruột đỏ/trắng đạt độ tươi ngon cao.\n- **Bảo quản:** Kho mát 10-14°C, độ ẩm 90% giúp giữ quả tươi đẹp tới 15 ngày.\n- **Thu hoạch:** Cắt cuống dài 1-2cm, lau khô nhựa để tránh nấm bồ hóng phát triển trong điều kiện ẩm của ${weath}.`;
      case 'potato':
        return `🥔 **Khuyên dùng từ chuyên gia AgriScan AI:** Khoai tây chất lượng tốt, không mọc mầm.\n- **Bảo quản:** Để nơi tối, khô ráo và thoáng mát (8-10°C). Tuyệt đối tránh ánh sáng mặt trời trực tiếp để ngăn hình thành chất độc Solanine (chất làm khoai hóa xanh).\n- **Mẹo:** Xếp chung với vài quả táo để làm chậm quá trình mọc mầm.`;
      case 'corn':
        return `🌽 **Khuyên dùng từ chuyên gia AgriScan AI:** Ngô ngọt đạt độ tươi ngon lý tưởng tại ${prov}.\n- **Bảo quản:** Nên chế biến hoặc đông lạnh sớm vì hàm lượng đường trong ngô giảm nhanh sau khi bẻ. Giữ lạnh 0-2°C nếu chưa sử dụng.\n- **Mùa vụ:** Ngô thu hoạch đúng độ chín trong ${sea} đạt hàm lượng dinh dưỡng tối ưu.`;
      default:
        return `🌱 **Khuyên dùng từ chuyên gia AgriScan AI:** Mẫu nông sản đạt tiêu chuẩn tươi tốt. Giữ bảo quản mát ở điều kiện tối ưu để duy trì độ tươi kéo dài.`;
    }
  } else {
    // Rotten / Defective
    switch (f) {
      case 'banana':
        return `⚠️ **Cảnh báo dịch bệnh từ AgriScan AI (Hỏng - Rotten):** Phát hiện vết thối đen quả chuối tại ${prov} do nấm *Colletotrichum musae* (Thán thư).\n- **Nguyên nhân:** Lây lan mạnh trong điều kiện ${weath} ẩm ướt, nhiệt độ cao của ${sea}.\n- **Giải pháp:** \n  1. Loại bỏ ngay các quả bệnh để tránh lây nhiễm chéo.\n  2. Rửa quả bằng nước ozon hoặc ngâm sát khuẩn sinh học nhẹ trước khi đóng gói.\n  3. Giảm độ ẩm kho bảo quản xuống dưới 80%.`;
      case 'apple':
        return `⚠️ **Cảnh báo dịch bệnh từ AgriScan AI (Hỏng - Rotten):** Phát hiện nấm mốc xanh hoặc thối nâu trái táo do nấm *Penicillium expansum*.\n- **Nguyên nhân:** Bào tử nấm xâm nhập qua các vết trầy xước khi thu hoạch dưới thời tiết ${weath}.\n- **Giải pháp:** \n  1. Loại bỏ các quả dập nát, hỏng hoàn toàn.\n  2. Khử trùng khay chứa mẫu bằng cồn y tế hoặc nước Nano Bạc.\n  3. Tránh xếp táo quá dày gây bí khí trong ${sea}.`;
      case 'orange':
        return `⚠️ **Cảnh báo dịch bệnh từ AgriScan AI (Hỏng - Rotten):** Cam bị nhiễm mốc xanh lá/mốc xanh lam (Penicillium digitatum).\n- **Nguyên nhân:** Xâm nhập qua vết thương cơ giới trong quá trình vận chuyển thô sơ tại ${prov}.\n- **Giải pháp:** \n  1. Cô lập lô hàng bị nhiễm để tránh bào tử nấm phát tán theo gió.\n  2. Tránh thu hoạch cam vào ngày mưa ẩm ${weath}.\n  3. Sử dụng sáp bôi đầu cuống chuyên dụng để kháng khuẩn.`;
      case 'mango':
        return `⚠️ **Cảnh báo dịch bệnh từ AgriScan AI (Hỏng - Rotten):** Phát hiện thán thư hoặc thối đầu cuống xoài (Lasiodiplodia theobromae).\n- **Nguyên nhân:** Phát triển cực nhanh trong ${sea} nóng ẩm khi gặp mưa rào (${weath}).\n- **Giải pháp:**\n  1. Cắt tỉa cuống xoài cẩn thận, không làm trầy xước vỏ.\n  2. Xử lý nhiệt (ngâm nước ấm 52°C trong 5 phút) để tiêu diệt bào tử nấm ẩn dưới vỏ.\n  3. Phun phòng trừ nấm sinh học định kỳ trước khi thu hoạch 15 ngày.`;
      case 'tomato':
        return `⚠️ **Cảnh báo dịch bệnh từ AgriScan AI (Hỏng - Rotten):** Cà chua bị thối nhũn hoặc mốc sương do nấm *Phytophthora infestans*.\n- **Nguyên nhân:** Thường xuất hiện trong điều kiện sương mù ẩm ướt hoặc mưa nhiều (${weath}).\n- **Giải pháp:**\n  1. Tiêu hủy hoàn toàn tàn dư cây bệnh.\n  2. Hạn chế tưới phun mưa trực tiếp lên quả vào buổi tối trong ${sea}.\n  3. Tăng cường thông gió nhà kính và rải rơm lót quả khô ráo.`;
      case 'dragon_fruit':
        return `⚠️ **Cảnh báo dịch bệnh từ AgriScan AI (Hỏng - Rotten):** Phát hiện đốm nâu (nấm tắc kè) hoặc thối cành/quả thanh long do nấm *Neoscytalidium dimidiatum*.\n- **Nguyên nhân:** Lây lan cực nhanh do độ ẩm cao trong ${sea}.\n- **Giải pháp:**\n  1. Cắt bỏ và tiêu hủy phần quả/cành bị bệnh, không vứt bừa bãi ngoài vườn.\n  2. Phun khử trùng vườn bằng các chế phẩm Nano đồng sinh học.\n  3. Giữ gốc thông thoáng, tránh ngập úng nước khi thời tiết ${weath}.`;
      case 'potato':
        return `⚠️ **Cảnh báo dịch bệnh từ AgriScan AI (Hỏng - Rotten):** Phát hiện dấu hiệu thối ướt (Soft Rot) hoặc bệnh mốc sương củ khoai tây.\n- **Nguyên nhân:** Vi khuẩn *Pectobacterium* xâm nhập qua đất ẩm ướt hoặc bảo quản trong môi trường bí khí, nóng bức.\n- **Giải pháp:**\n  1. Loại bỏ củ thối để tránh chảy nước thối lây sang củ lành.\n  2. Phơi khô củ ở nơi râm mát trước khi đưa vào kho bảo quản.\n  3. Không bảo quản khoai tây trong túi nilon kín trong ${sea}.`;
      case 'corn':
        return `⚠️ **Cảnh báo dịch bệnh từ AgriScan AI (Hỏng - Rotten):** Phát hiện nấm mốc đen hoặc mốc hồng trên hạt ngô (Fusarium/Aspergillus).\n- **Nguyên nhân:** Độ ẩm hạt ngô khi thu hoạch quá cao kết hợp thời tiết ${weath} nóng bức tạo độc tố Aflatoxin nguy hiểm.\n- **Giải pháp:**\n  1. Tuyệt đối không cho gia súc ăn ngô đã bị mốc đen/mốc hồng.\n  2. Phơi khô hoặc sấy hạt ngô ngay lập tức xuống độ ẩm an toàn < 14%.\n  3. Bảo quản ngô hạt trong bao tải dứa thoáng khí tại nơi cao ráo.`;
      default:
        return `⚠️ **Cảnh báo từ AgriScan AI (Hỏng - Rotten):** Phát hiện dấu hiệu hư hỏng hoặc thối rữa của nông sản tại ${prov}.\n- **Khuyến nghị:** Tách biệt ngay mẫu bệnh, làm sạch dụng cụ chứa và điều chỉnh nhiệt độ/độ ẩm kho mát về mức tối ưu để làm chậm sự phát triển của nấm mốc.`;
    }
  }
}

/**
 * Parse multipart form data bằng formidable
 */
async function parseForm(
  req: NextApiRequest
): Promise<{ fields: formidable.Fields; files: formidable.Files }> {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }

  const form = formidable({
    uploadDir: UPLOAD_DIR,
    keepExtensions: true,
    maxFileSize: 10 * 1024 * 1024, // 10MB
  });

  return new Promise((resolve, reject) => {
    form.parse(req, (err, fields, files) => {
      if (err) reject(err);
      else resolve({ fields, files });
    });
  });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  if (req.method !== 'POST') {
    return res
      .status(405)
      .json({ success: false, error: 'Chỉ chấp nhận phương thức POST' });
  }

  let tempFilePath: string | null = null;

  try {
    // ── Bước 1: Parse ảnh và fields từ form upload ──────────────────────
    const { fields, files } = await parseForm(req);

    const fileField = files['file'];
    if (!fileField) {
      return res.status(400).json({
        success: false,
        error: "Không tìm thấy file. Key phải là 'file'",
      });
    }

    const uploadedFile: FormidableFile = Array.isArray(fileField)
      ? fileField[0]!
      : fileField;

    tempFilePath = uploadedFile.filepath;
    const filename = uploadedFile.originalFilename ?? 'image.jpg';
    const mimeType = uploadedFile.mimetype ?? 'image/jpeg';

    // Đọc các trường bối cảnh nông sản gửi từ Frontend
    const getSingleField = (key: string): string => {
      const val = fields[key];
      if (Array.isArray(val)) return val[0] ?? '';
      return val ?? '';
    };

    const cropType = getSingleField('crop_type') || 'auto';
    const province = getSingleField('province') || 'auto';
    const season = getSingleField('season') || 'auto';
    const weather = getSingleField('weather') || 'auto';
    const tempVal = getSingleField('temperature');
    const humVal = getSingleField('humidity');

    const temperature = tempVal ? parseFloat(tempVal) : undefined;
    const humidity = humVal ? parseFloat(humVal) : undefined;

    // ── Bước 2: Đọc file và gọi Flask AI ─────────────────────────────────
    const imageBuffer = fs.readFileSync(tempFilePath);

    let flaskResult: FlaskPredictResponse;
    try {
      flaskResult = await callFlaskPredict(imageBuffer, filename, mimeType, cropType);
    } catch (flaskErr: unknown) {
      const msg =
        flaskErr instanceof Error ? flaskErr.message : 'Lỗi Flask không xác định';
      return res.status(502).json({
        success: false,
        error: `Lỗi kết nối AI Backend: ${msg}`,
      });
    }

    // Sinh lời khuyên nông nghiệp chuyên sâu
    const advice = generateAdvice(
      flaskResult.best_fruit,
      flaskResult.quality_status,
      province,
      season,
      weather
    );

    // ── Bước 3: Lưu kết quả vào DB MySQL qua Prisma ──────────────────────
    const saved = await prisma.scanHistory.create({
      data: {
        fruitType: flaskResult.best_fruit,
        fruitConfidence: flaskResult.best_fruit_confidence,
        qualityStatus: flaskResult.quality_status,
        qualityConfidence: flaskResult.quality_confidence,
        originalImage: flaskResult.original_image,
        heatmapImage: flaskResult.heatmap_image,
        advice: advice,
        province: province !== 'auto' ? province : null,
        season: season !== 'auto' ? season : null,
        weather: weather !== 'auto' ? weather : null,
        temperature: temperature,
        humidity: humidity,
      },
    });

    // ── Bước 4: Trả về kết quả đầy đủ ────────────────────────────────────
    return res.status(200).json({
      success: true,
      scanId: saved.id,
      fruitType: flaskResult.best_fruit,
      fruitConfidence: flaskResult.best_fruit_confidence,
      qualityStatus: flaskResult.quality_status,
      qualityConfidence: flaskResult.quality_confidence,
      fruitPredictions: flaskResult.fruit_predictions,
      qualityPredictions: flaskResult.quality_predictions,
      originalImage: flaskResult.original_image,
      heatmapImage: flaskResult.heatmap_image,
      createdAt: saved.createdAt.toISOString(),
      advice: advice,
      province: saved.province ?? undefined,
      season: saved.season ?? undefined,
      weather: saved.weather ?? undefined,
      temperature: saved.temperature ?? undefined,
      humidity: saved.humidity ?? undefined,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi máy chủ';
    console.error('[predict] Unexpected error:', err);
    return res.status(500).json({ success: false, error: message });
  } finally {
    // Xoá file tạm sau khi xử lý xong
    if (tempFilePath && fs.existsSync(tempFilePath)) {
      fs.unlinkSync(tempFilePath);
    }
  }
}
