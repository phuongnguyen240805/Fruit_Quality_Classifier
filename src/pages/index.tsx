import { useState, useEffect, useCallback } from 'react';
import Head from 'next/head';
import AppNav from '@/components/AppNav';



interface QueueItem {
  id: string;
  file: File;
  name: string;
  size: number;
  previewUrl: string;
  status: 'idle' | 'processing' | 'completed' | 'failed';
  error?: string;
  result?: {
    scanId: number;
    fruitType: string;
    fruitConfidence: number;
    qualityStatus: string;
    qualityConfidence: number;
    fruitPredictions: Record<string, number>;
    qualityPredictions: { fresh: number; rotten: number };
    originalImage: string;
    heatmapImage: string;
    advice: string;
    province?: string;
    season?: string;
    weather?: string;
    temperature?: number;
    humidity?: number;
    createdAt: string;
  };
}

export default function Index() {
  // --- Trạng thái kết nối Backend AI ---
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  // --- Cấu hình Bối cảnh Nông nghiệp ---
  const [cropType, setCropType] = useState<string>('auto');
  const [province, setProvince] = useState<string>('Lâm Đồng');
  const [season, setSeason] = useState<string>('Hạ');
  const [weather, setWeather] = useState<string>('Mưa ẩm');
  const [temperature, setTemperature] = useState<number>(26);
  const [humidity, setHumidity] = useState<number>(85);

  // --- Hàng đợi quét ảnh ---
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);

  // --- Bản ghi đang hiển thị ở bảng phân tích ---
  const [viewerData, setViewerData] = useState<{
    id?: number | string;
    originalImage: string;
    heatmapImage: string;
    fruitType: string;
    fruitConfidence: number;
    qualityStatus: string;
    qualityConfidence: number;
    fruitPredictions: Record<string, number>;
    qualityPredictions: { fresh: number; rotten: number };
    advice: string;
    province?: string;
    season?: string;
    weather?: string;
    temperature?: number;
    humidity?: number;
    createdAt: string;
  } | null>(null);

  // --- Tự động tính toán Mùa vụ dựa trên ngày hiện tại ---
  useEffect(() => {
    const currentMonth = new Date().getMonth() + 1;
    let autoSeason = 'Hạ';
    if (currentMonth >= 3 && currentMonth <= 5) autoSeason = 'Xuân';
    else if (currentMonth >= 6 && currentMonth <= 8) autoSeason = 'Hạ';
    else if (currentMonth >= 9 && currentMonth <= 11) autoSeason = 'Thu';
    else autoSeason = 'Đông';
    setSeason(autoSeason);
  }, []);

  // --- Kiểm tra sức khoẻ AI Backend (Flask) ---
  const checkBackendHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      if (data.status === 'ok') {
        setBackendStatus('online');
      } else {
        setBackendStatus('offline');
      }
    } catch {
      setBackendStatus('offline');
    }
  }, []);

  useEffect(() => {
    checkBackendHealth();
    const interval = setInterval(checkBackendHealth, 15000);
    return () => clearInterval(interval);
  }, [checkBackendHealth]);



  // --- Xử lý tải ảnh lên khay quét ---
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const filesArray = Array.from(e.target.files);
      const newItems: QueueItem[] = filesArray.map((file) => ({
        id: Math.random().toString(36).substring(2, 9),
        file,
        name: file.name,
        size: file.size,
        previewUrl: URL.createObjectURL(file),
        status: 'idle',
      }));

      setQueue((prev) => [...prev, ...newItems]);
      if (!activeItemId && newItems[0]) {
        setActiveItemId(newItems[0].id);
      }
    }
    e.target.value = ''; // Reset input
  };

  // --- Xoá một phần tử khỏi khay quét ---
  const removeQueueItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setQueue((prev) => {
      const filtered = prev.filter((item) => item.id !== id);
      if (activeItemId === id) {
        setActiveItemId(filtered[0]?.id || null);
      }
      return filtered;
    });
  };

  // --- Xoá sạch khay quét ---
  const clearQueue = () => {
    if (isScanning) return;
    queue.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setQueue([]);
    setActiveItemId(null);
  };

  // --- Tiến trình phân tích quét ảnh nông sản hàng loạt ---
  const startBatchScan = async () => {
    if (queue.length === 0 || isScanning) return;
    setIsScanning(true);

    const itemsToScan = queue.filter((item) => item.status === 'idle' || item.status === 'failed');
    
    // Đánh dấu trạng thái bắt đầu quét
    for (let i = 0; i < itemsToScan.length; i++) {
      const currentItem = itemsToScan[i]!;
      setActiveItemId(currentItem.id);
      
      setQueue((prev) =>
        prev.map((item) => (item.id === currentItem.id ? { ...item, status: 'processing' } : item))
      );

      const formData = new FormData();
      formData.append('file', currentItem.file);
      formData.append('crop_type', cropType);
      formData.append('province', province);
      formData.append('season', season);
      formData.append('weather', weather);
      formData.append('temperature', temperature.toString());
      formData.append('humidity', humidity.toString());

      try {
        const res = await fetch('/api/predict', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (data.success) {
          const result = data;
          setQueue((prev) =>
            prev.map((item) =>
              item.id === currentItem.id
                ? { ...item, status: 'completed', result }
                : item
            )
          );

          // Cập nhật màn hình hiển thị kết quả phân tích tức thời
          const viewPayload = {
            id: 'temp-' + currentItem.id,
            originalImage: result.originalImage,
            heatmapImage: result.heatmapImage,
            fruitType: result.fruitType,
            fruitConfidence: result.fruitConfidence,
            qualityStatus: result.qualityStatus,
            qualityConfidence: result.qualityConfidence,
            fruitPredictions: result.fruitPredictions,
            qualityPredictions: result.qualityPredictions,
            advice: result.advice,
            province: result.province,
            season: result.season,
            weather: result.weather,
            temperature: result.temperature,
            humidity: result.humidity,
            createdAt: result.createdAt,
          };
          setViewerData(viewPayload);

        } else {
          setQueue((prev) =>
            prev.map((item) =>
              item.id === currentItem.id
                ? { ...item, status: 'failed', error: data.error || 'Lỗi không xác định' }
                : item
            )
          );
        }
      } catch (err: any) {
        setQueue((prev) =>
          prev.map((item) =>
            item.id === currentItem.id
              ? { ...item, status: 'failed', error: err.message || 'Lỗi kết nối máy chủ' }
              : item
          )
        );
      }
    }

    setIsScanning(false);
  };

  // --- Lựa chọn phần tử từ tray để xem chi tiết ---
  const handleSelectQueueItem = (item: QueueItem) => {
    setActiveItemId(item.id);
    if (item.result) {
      setViewerData({
        id: 'temp-' + item.id,
        originalImage: item.result.originalImage,
        heatmapImage: item.result.heatmapImage,
        fruitType: item.result.fruitType,
        fruitConfidence: item.result.fruitConfidence,
        qualityStatus: item.result.qualityStatus,
        qualityConfidence: item.result.qualityConfidence,
        fruitPredictions: item.result.fruitPredictions,
        qualityPredictions: item.result.qualityPredictions,
        advice: item.result.advice,
        province: item.result.province,
        season: item.result.season,
        weather: item.result.weather,
        temperature: item.result.temperature,
        humidity: item.result.humidity,
        createdAt: item.result.createdAt,
      });
    } else {
      // Nếu chưa quét, chỉ hiển thị ảnh gốc dạng preview url tạm thời
      setViewerData({
        id: 'preview-' + item.id,
        originalImage: item.previewUrl,
        heatmapImage: '',
        fruitType: 'Chờ phân tích',
        fruitConfidence: 0,
        qualityStatus: 'fresh',
        qualityConfidence: 0,
        fruitPredictions: {},
        qualityPredictions: { fresh: 0, rotten: 0 },
        advice: 'Hãy bắt đầu nhấn nút "Bắt đầu Quét Hàng loạt" để AI phân tích hình ảnh và bối cảnh nông nghiệp của bạn.',
        province: province,
        season: season,
        weather: weather,
        temperature: temperature,
        humidity: humidity,
        createdAt: new Date().toISOString(),
      });
    }
  };

  // --- Trực quan hoá tên tiếng Việt cho loại quả ---
  const translateCropName = (crop: string) => {
    switch (crop.toLowerCase()) {
      case 'apple': return 'Táo (Apple)';
      case 'banana': return 'Chuối (Banana)';
      case 'orange': return 'Cam (Orange)';
      case 'mango': return 'Xoài (Mango)';
      case 'tomato': return 'Cà chua (Tomato)';
      case 'dragon_fruit': return 'Thanh long (Dragon Fruit)';
      case 'potato': return 'Khoai tây (Potato)';
      case 'corn': return 'Ngô ngọt (Corn)';
      default: return crop;
    }
  };

  // RENDER UI
  return (
    <div className="min-h-screen bg-[#F8F9FA] text-gray-800 font-sans antialiased">
      <Head>
        <title>AgriScan AI - Phân Tích & Giám Sát Chất Lượng Nông Sản Kỹ Thuật Số</title>
        <meta name="description" content="Nền tảng kiểm định chất lượng nông sản ứng dụng Trí tuệ Nhân tạo CNN và Giải pháp Khuyến nghị bối cảnh nâng cao." />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <AppNav />

      {/* --- MAIN WIDESCREEN GRID --- */}
      <main className="max-w-[1700px] mx-auto p-6 grid grid-cols-1 xl:grid-cols-12 gap-6">
        
        {/* ================= COLUMN 1: AGRICULTURAL CONTEXT & TRAYS (5 cols) ================= */}
        <section className="xl:col-span-5 flex flex-col space-y-6">
          
          {/* Card 1: Agricultural Context Parameters */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center space-x-2 pb-4 mb-4 border-b border-gray-100">
              <span className="text-blue-600">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 002 2h2m4-3.5a2 2 0 00-2-2h-1.5a2 2 0 00-2 2v1.4a2 2 0 01-1.2 1.884L13 15.378m-5.4-3h1.8a2 2 0 002-2v-3.7" />
                </svg>
              </span>
              <h2 className="text-sm font-bold tracking-wider uppercase text-gray-900">Bối Cảnh Nông Nghiệp & Môi Trường</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Crop Selector */}
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Loại nông sản kiểm định</label>
                <select
                  value={cropType}
                  onChange={(e) => setCropType(e.target.value)}
                  className="w-full text-xs font-medium bg-gray-50 border border-gray-200 rounded-lg p-2.5 focus:ring-1 focus:ring-blue-500 focus:bg-white outline-none transition"
                >
                  <option value="auto">🔍 Tự Động Phân Loại (Auto Detect)</option>
                  <option value="apple">🍎 Táo (Apple)</option>
                  <option value="banana">🍌 Chuối (Banana)</option>
                  <option value="orange">🍊 Cam (Orange)</option>
                  <option value="mango">🥭 Xoài (Mango)</option>
                  <option value="tomato">🍅 Cà chua (Tomato)</option>
                  <option value="dragon_fruit">🌵 Thanh long (Dragon Fruit)</option>
                  <option value="potato">🥔 Khoai tây (Potato)</option>
                  <option value="corn">🌽 Ngô ngọt (Corn)</option>
                </select>
              </div>

              {/* Province Dropdown */}
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Tỉnh thành thực tế</label>
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full text-xs font-medium bg-gray-50 border border-gray-200 rounded-lg p-2.5 focus:ring-1 focus:ring-blue-500 focus:bg-white outline-none transition"
                >
                  <option value="Lâm Đồng">Lâm Đồng (Đà Lạt)</option>
                  <option value="Bắc Giang">Bắc Giang (Lục Ngạn)</option>
                  <option value="Tiền Giang">Tiền Giang (Mỹ Tho)</option>
                  <option value="Đà Nẵng">Đà Nẵng</option>
                  <option value="Đắk Lắk">Đắk Lắk (Buôn Ma Thuột)</option>
                  <option value="Đồng Tháp">Đồng Tháp (Sa Đéc)</option>
                  <option value="Bến Tre">Bến Tre</option>
                  <option value="Hưng Yên">Hưng Yên</option>
                  <option value="Sơn La">Sơn La</option>
                  <option value="Bình Thuận">Bình Thuận</option>
                </select>
              </div>

              {/* Weather selector */}
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Thời tiết lúc quét</label>
                <select
                  value={weather}
                  onChange={(e) => setWeather(e.target.value)}
                  className="w-full text-xs font-medium bg-gray-50 border border-gray-200 rounded-lg p-2.5 focus:ring-1 focus:ring-blue-500 focus:bg-white outline-none transition"
                >
                  <option value="Mưa ẩm">🌧️ Mưa nhiều, ẩm ướt</option>
                  <option value="Nắng gắt">☀️ Nắng nóng gay gắt</option>
                  <option value="Sương mù">🌫️ Sương mù, độ ẩm cao</option>
                  <option value="Nhiều mây">☁️ Trời râm, nhiều mây</option>
                  <option value="Khô hanh">🍂 Khô hanh, gió mùa</option>
                  <option value="Ôn hòa">🍃 Thời tiết ôn hòa</option>
                </select>
              </div>

              {/* Season Selection (Static display, Auto calculated) */}
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Mùa vụ hiện hành</label>
                <div className="relative">
                  <select
                    value={season}
                    onChange={(e) => setSeason(e.target.value)}
                    className="w-full text-xs font-medium bg-gray-100 border border-gray-200 rounded-lg p-2.5 focus:ring-1 focus:ring-blue-500 focus:bg-white outline-none transition cursor-pointer"
                  >
                    <option value="Xuân">🌸 Vụ Xuân (Tháng 3 - 5)</option>
                    <option value="Hạ">☀️ Vụ Hạ (Tháng 6 - 8)</option>
                    <option value="Thu">🍂 Vụ Thu (Tháng 9 - 11)</option>
                    <option value="Đông">❄️ Vụ Đông (Tháng 12 - 2)</option>
                  </select>
                  <span className="absolute right-8 top-3 text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold uppercase pointer-events-none">Auto</span>
                </div>
              </div>
            </div>

            {/* Slider parameters */}
            <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-bold text-gray-500 uppercase">Nhiệt độ môi trường</span>
                  <span className="font-mono font-bold text-blue-600">{temperature}°C</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="45"
                  value={temperature}
                  onChange={(e) => setTemperature(parseInt(e.target.value))}
                  className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-bold text-gray-500 uppercase">Độ ẩm tương đối</span>
                  <span className="font-mono font-bold text-blue-600">{humidity}%</span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="100"
                  value={humidity}
                  onChange={(e) => setHumidity(parseInt(e.target.value))}
                  className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Interactive Scanner Tray */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm flex-1 flex flex-col min-h-[400px]">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-gray-100">
              <div className="flex items-center space-x-2">
                <span className="text-blue-600">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                  </svg>
                </span>
                <h2 className="text-sm font-bold tracking-wider uppercase text-gray-900">Khay Nạp Nông Sản Hàng Loạt</h2>
              </div>
              <span className="text-[11px] font-mono text-gray-400 bg-gray-50 px-2 py-0.5 rounded border">
                Queue: {queue.length} items
              </span>
            </div>

            {/* Drag & Drop Input Zone */}
            <div className="relative border-2 border-dashed border-gray-200 rounded-xl p-6 text-center hover:border-blue-400 hover:bg-blue-50/20 transition cursor-pointer flex flex-col items-center justify-center">
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={handleFileChange}
                disabled={isScanning}
                className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
              />
              <div className="w-10 h-10 bg-gray-50 border rounded-lg flex items-center justify-center text-gray-400 mb-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" />
                </svg>
              </div>
              <h3 className="text-xs font-bold text-gray-700">Chọn 1 hoặc nhiều ảnh nông sản</h3>
              <p className="text-[10px] text-gray-400 mt-1">Kéo thả tệp tin hoặc duyệt thư mục của bạn (JPEG, PNG tối đa 10MB)</p>
            </div>

            {/* Visual Scan Queue List */}
            <div className="flex-1 overflow-y-auto mt-4 space-y-2.5 max-h-[280px] pr-1">
              {queue.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center py-8 text-center text-gray-400">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 mb-1.5 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p className="text-xs font-semibold">Chưa có mẫu nào được xếp hàng</p>
                  <p className="text-[10px] opacity-70">Hãy xếp các lát ảnh quả vào đây để bắt đầu phân tích</p>
                </div>
              ) : (
                queue.map((item) => {
                  const isActive = activeItemId === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectQueueItem(item)}
                      className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition ${
                        isActive
                          ? 'border-blue-500 bg-blue-50/30'
                          : 'border-gray-200 bg-gray-50 hover:bg-gray-100/50'
                      }`}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        {/* Queue image preview with scanning glow overlay if active & processing */}
                        <div className="relative w-10 h-10 border rounded bg-white overflow-hidden flex-shrink-0">
                          <img src={item.previewUrl} className="w-full h-full object-cover" alt="" />
                          {item.status === 'processing' && (
                            <div className="absolute inset-0 bg-blue-500/20 flex items-center justify-center">
                              <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping"></span>
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-800 truncate" title={item.name}>
                            {item.name}
                          </p>
                          <p className="text-[10px] text-gray-400 font-mono">
                            {(item.size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3">
                        {/* Status badges */}
                        {item.status === 'idle' && (
                          <span className="text-[9px] font-bold text-gray-500 bg-gray-100 border px-1.5 py-0.5 rounded uppercase">Chờ</span>
                        )}
                        {item.status === 'processing' && (
                          <span className="text-[9px] font-bold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded animate-pulse uppercase">Đang quét</span>
                        )}
                        {item.status === 'completed' && (
                          <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded flex items-center space-x-0.5 uppercase">
                            <span>Đã quét</span>
                            {item.result && (
                              <span className={`w-1.5 h-1.5 rounded-full ${item.result.qualityStatus === 'fresh' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                            )}
                          </span>
                        )}
                        {item.status === 'failed' && (
                          <span className="text-[9px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded uppercase" title={item.error}>Thất bại</span>
                        )}

                        {/* Remove item button */}
                        {!isScanning && (
                          <button
                            onClick={(e) => removeQueueItem(item.id, e)}
                            className="p-1 text-gray-300 hover:text-rose-500 rounded hover:bg-gray-100 transition"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Tray Action Controllers */}
            <div className="mt-4 pt-4 border-t border-gray-100 flex space-x-3">
              <button
                disabled={isScanning || queue.length === 0 || backendStatus !== 'online'}
                onClick={startBatchScan}
                className="flex-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 shadow-md shadow-blue-200 hover:shadow-none p-3 rounded-lg flex items-center justify-center space-x-2 transition"
              >
                {isScanning ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-3 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Hệ Thống Đang Quét...</span>
                  </>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    <span>Bắt đầu Quét Hàng loạt</span>
                  </>
                )}
              </button>

              <button
                disabled={isScanning || queue.length === 0}
                onClick={clearQueue}
                className="text-xs font-bold text-gray-500 bg-gray-50 border border-gray-200 hover:bg-gray-100 p-3 rounded-lg flex items-center justify-center space-x-1.5 transition"
                title="Làm trống khay quét"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                <span>Xóa hết</span>
              </button>
            </div>
          </div>
        </section>

        {/* ================= COLUMN 2: INSPECTION & INSIGHT DIAGNOSTICS (7 cols) ================= */}
        <section className="xl:col-span-7 flex flex-col space-y-6">
          
          {viewerData ? (
            <>
              {/* Dual-View Microscope Panel */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-gray-100">
                  <div className="flex items-center space-x-2">
                    <span className="text-blue-600">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </span>
                    <h2 className="text-sm font-bold tracking-wider uppercase text-gray-900">Khung Soi Song Song (Dual-View Microscope)</h2>
                  </div>
                  {viewerData.createdAt && (
                    <span className="text-[10px] font-mono text-gray-400">
                      Scan-Time: {new Date(viewerData.createdAt).toLocaleTimeString()} {new Date(viewerData.createdAt).toLocaleDateString()}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Left: Original View with focal grids */}
                  <div className="flex flex-col">
                    <div className="text-xs font-bold text-gray-500 uppercase mb-2 text-center">Mẫu gốc (Original Optical View)</div>
                    <div className="relative border border-gray-200 rounded-lg overflow-hidden bg-gray-50 flex items-center justify-center aspect-square shadow-inner">
                      <img src={viewerData.originalImage} className="w-full h-full object-cover" alt="Original Scan" />
                      
                      {/* Interactive green focal HUD grid */}
                      <div className="absolute inset-0 p-4 pointer-events-none flex flex-col justify-between">
                        <div className="flex justify-between">
                          <div className="w-4 h-4 border-t-2 border-l-2 border-emerald-500"></div>
                          <div className="w-4 h-4 border-t-2 border-r-2 border-emerald-500"></div>
                        </div>
                        
                        {/* Center HUD crosshair */}
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="relative w-8 h-8 opacity-25 flex items-center justify-center">
                            <div className="absolute w-full h-[1px] bg-emerald-500"></div>
                            <div className="absolute h-full w-[1px] bg-emerald-500"></div>
                            <div className="w-2.5 h-2.5 rounded-full border border-emerald-500 bg-transparent"></div>
                          </div>
                        </div>

                        <div className="flex justify-between">
                          <div className="w-4 h-4 border-b-2 border-l-2 border-emerald-500"></div>
                          <div className="w-4 h-4 border-b-2 border-r-2 border-emerald-500"></div>
                        </div>
                      </div>

                      {/* Laser scanner animation */}
                      {isScanning && activeItemId && ('temp-' + activeItemId === viewerData.id) && (
                        <div className="absolute w-full h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-lg shadow-emerald-400 animate-scan-line pointer-events-none"></div>
                      )}
                    </div>
                  </div>

                  {/* Right: Grad-CAM Explainable AI Heatmap */}
                  <div className="flex flex-col">
                    <div className="text-xs font-bold text-gray-500 uppercase mb-2 text-center">Bản đồ nhiệt tích chập (CNN Grad-CAM Heatmap)</div>
                    <div className="relative border border-gray-200 rounded-lg overflow-hidden bg-gray-100 flex items-center justify-center aspect-square shadow-inner">
                      {viewerData.heatmapImage ? (
                        <>
                          <img src={viewerData.heatmapImage} className="w-full h-full object-cover" alt="Gradcam Heatmap" />
                          <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded text-[9px] font-mono font-semibold text-white">
                            XAI Attention Region
                          </div>
                        </>
                      ) : (
                        <div className="text-center p-8 text-gray-400 flex flex-col items-center justify-center">
                          <div className="w-8 h-8 border border-dashed rounded-full flex items-center justify-center mb-1.5 animate-spin">
                            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                          </div>
                          <span className="text-xs font-semibold">Chờ sinh chập mô hình...</span>
                          <span className="text-[9px] opacity-75 mt-0.5">Vùng ảnh hưởng nấm mốc/thối rữa</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Insights & Analysis results */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                <div className="flex items-center space-x-2 pb-3 mb-4 border-b border-gray-100">
                  <span className="text-blue-600">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                  </span>
                  <h2 className="text-sm font-bold tracking-wider uppercase text-gray-900">Báo Cáo Kiểm Định AI</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Quality Freshness gauge */}
                  <div className="md:col-span-1 border border-gray-100 rounded-xl p-4 bg-gray-50 flex flex-col items-center justify-center text-center shadow-inner">
                    <span className="text-xs font-bold text-gray-500 uppercase mb-2">Chỉ số Tươi ngon</span>
                    
                    {/* Ring gauge */}
                    <div className="relative w-28 h-28 flex items-center justify-center">
                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                        <path
                          className="text-gray-200"
                          strokeWidth="2"
                          stroke="currentColor"
                          fill="transparent"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                        <path
                          className={viewerData.qualityStatus === 'fresh' ? 'text-emerald-500' : 'text-rose-500'}
                          strokeWidth="2.5"
                          strokeDasharray={`${viewerData.qualityConfidence}, 100`}
                          strokeLinecap="round"
                          stroke="currentColor"
                          fill="transparent"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                      </svg>
                      <div className="absolute flex flex-col items-center justify-center">
                        <span className="text-xl font-bold font-mono tracking-tight text-gray-900">{viewerData.qualityConfidence.toFixed(1)}%</span>
                        <span className="text-[8px] text-gray-400 uppercase font-bold tracking-wider">Độ Tin Cậy</span>
                      </div>
                    </div>

                    <div className="mt-3.5 w-full">
                      {viewerData.qualityStatus === 'fresh' ? (
                        <div className="bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg p-2 font-bold text-xs">
                          🛡️ GRADE A - PREMIUM
                        </div>
                      ) : (
                        <div className="bg-rose-50 text-rose-700 border border-rose-200 rounded-lg p-2 font-bold text-xs">
                          ⚠️ DEFECTIVE - HƯ HỎNG
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Multi-crop classification chart representation */}
                  <div className="md:col-span-2 space-y-2 border border-gray-100 rounded-xl p-4 bg-white shadow-inner flex flex-col justify-between">
                    <div>
                      <span className="block text-xs font-bold text-gray-500 uppercase mb-2.5">
                        Phân loại chủng loại nông sản (8 lớp)
                      </span>
                      <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                        {Object.keys(viewerData.fruitPredictions).length > 0 ? (
                          Object.entries(viewerData.fruitPredictions)
                            .sort((a, b) => b[1] - a[1])
                            .map(([crop, conf]) => {
                              const isDetected = crop.toLowerCase() === viewerData.fruitType.toLowerCase();
                              return (
                                <div key={crop} className="flex items-center space-x-3 text-xs">
                                  <span className={`w-28 font-semibold truncate ${isDetected ? 'text-blue-600 font-bold' : 'text-gray-600'}`}>
                                    {translateCropName(crop)}
                                  </span>
                                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-500 ${isDetected ? 'bg-blue-600' : 'bg-gray-300'}`}
                                      style={{ width: `${conf}%` }}
                                    ></div>
                                  </div>
                                  <span className={`w-10 text-right font-mono font-semibold ${isDetected ? 'text-blue-600 font-bold' : 'text-gray-400'}`}>
                                    {conf.toFixed(1)}%
                                  </span>
                                </div>
                              );
                            })
                        ) : (
                          <div className="text-center text-xs text-gray-400 py-4">Chưa có phân tích dữ liệu các lớp nông sản</div>
                        )}
                      </div>
                    </div>

                    {/* Metadata tags */}
                    <div className="pt-3 border-t border-gray-100 flex flex-wrap gap-2 text-[10px] font-mono text-gray-500">
                      <span className="bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200">
                        Vị trí: 📍 {viewerData.province || province}
                      </span>
                      <span className="bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200">
                        Vụ: 📅 {viewerData.season || season}
                      </span>
                      <span className="bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200">
                        Thời tiết: {viewerData.weather || weather}
                      </span>
                      <span className="bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200">
                        Nhiệt độ: {viewerData.temperature || temperature}°C
                      </span>
                      <span className="bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200">
                        Độ ẩm: {viewerData.humidity || humidity}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Advisory module advice card */}
              <div className="bg-gradient-to-r from-blue-50/50 to-indigo-50/50 rounded-xl border border-blue-200/80 p-5 shadow-sm relative overflow-hidden">
                {/* Background medical grid icon */}
                <div className="absolute right-4 bottom-2 text-blue-100 opacity-60 pointer-events-none">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-28 w-28" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>

                <div className="flex items-start space-x-3.5 relative z-10">
                  <div className="w-10 h-10 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-600 flex-shrink-0 mt-0.5">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-gray-900 tracking-wide uppercase">Khuyến nghị Giải pháp Kỹ thuật Nông nghiệp</h3>
                    <p className="text-[10px] text-blue-600 font-mono tracking-wider font-semibold uppercase mt-0.5">
                      Được đề xuất bởi Chuyên gia AgriScan AI
                    </p>
                    <div className="mt-3 text-xs leading-relaxed text-gray-700 whitespace-pre-line space-y-2">
                      {/* Render advice replacing markdown markers with simple bold tags */}
                      {viewerData.advice.split('\n').map((line, idx) => {
                        if (line.startsWith('🌿') || line.startsWith('⚠️')) {
                          return <p key={idx} className="font-bold text-gray-900 text-[12px] flex items-center space-x-1 mt-2">{line}</p>;
                        }
                        if (line.startsWith('- **') || line.startsWith('*   **')) {
                          const boldContent = line.match(/\*\*(.*?)\*\*/);
                          const restContent = line.replace(/\*\*.*?\*\*/, '');
                          return (
                            <li key={idx} className="ml-4 list-disc text-gray-700 my-1">
                              <span className="font-bold text-gray-900">{boldContent ? boldContent[1] : ''}</span>
                              {restContent.replace(/^[-\*\s]+/, '')}
                            </li>
                          );
                        }
                        if (line.match(/^\d+\.\s/)) {
                          return <p key={idx} className="font-semibold text-gray-800 ml-4 my-1">{line}</p>;
                        }
                        return <p key={idx} className="text-gray-600 my-0.5">{line}</p>;
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Blank diagnostic placeholder when nothing is loaded */
            <div className="bg-white rounded-xl border border-gray-200 p-8 shadow-sm flex-1 flex flex-col items-center justify-center text-center min-h-[500px]">
              <div className="relative w-40 h-40 flex items-center justify-center mb-4">
                <div className="absolute inset-0 rounded-full border border-blue-200 animate-pulse bg-blue-50/10"></div>
                <div className="absolute inset-4 rounded-full border border-dashed border-blue-300 animate-grid-pulse"></div>
                <div className="w-24 h-24 rounded-full bg-blue-50 border border-blue-100 shadow-md flex items-center justify-center text-blue-600 relative">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                  </svg>
                </div>
              </div>
              <h2 className="text-base font-bold text-gray-800 tracking-wide uppercase">Hệ Thống Sẵn Sàng Phân Tích</h2>
              <p className="text-xs text-gray-400 mt-2 max-w-sm">
                Thiết lập bối cảnh môi trường nông nghiệp ở cột bên trái, tải ảnh lên khay nạp và nhấn nút khởi chạy để AI phân tích chuẩn đoán chất lượng nông sản.
              </p>
              <div className="mt-5 flex space-x-3">
                {/* <span className="text-[10px] bg-gray-100 px-2 py-1 rounded border font-semibold text-gray-500 uppercase tracking-wider">Không Dùng Webcam</span> */}
                <span className="text-[10px] bg-gray-100 px-2 py-1 rounded border font-semibold text-gray-500 uppercase tracking-wider">Hỗ Trợ 8 Loại Nông Sản</span>
                {/* <span className="text-[10px] bg-gray-100 px-2 py-1 rounded border font-semibold text-gray-500 uppercase tracking-wider">Grad-CAM XAI</span> */}
              </div>
            </div>
          )}
        </section>
      </main>



      {/* --- FOOTER --- */}
      <footer className="bg-white border-t border-gray-200 py-6 text-center text-[11px] text-gray-400 font-mono">
        <div>
          © {new Date().getFullYear()} AgriScan AI Laboratory Project. Designed with stark medical aesthetics.
        </div>
        <div className="mt-1 opacity-70">
          Powered by TensorFlow CNN Classifier & Next.js Full-Stack Bridge + MySQL.
        </div>
      </footer>
    </div>
  );
}
