import { useState, useEffect, useCallback } from 'react';
import Head from 'next/head';
import AppNav from '@/components/AppNav';

/* ─────────────────────────── Types ─────────────────────────── */
interface HistoryListItem {
  id: number;
  createdAt: string;
  fruitType: string;
  fruitConfidence: number;
  qualityStatus: string;
  qualityConfidence: number;
  advice: string | null;
  province: string | null;
  season: string | null;
  weather: string | null;
  temperature: number | null;
  humidity: number | null;
}

interface ScanDetail extends HistoryListItem {
  originalImage: string | null;
  heatmapImage: string | null;
}

/* ─────────────────────────── Helpers ───────────────────────── */
const CROP_LABELS: Record<string, string> = {
  apple: '🍎 Táo (Apple)',
  banana: '🍌 Chuối (Banana)',
  orange: '🍊 Cam (Orange)',
  mango: '🥭 Xoài (Mango)',
  tomato: '🍅 Cà chua (Tomato)',
  dragon_fruit: '🌵 Thanh long',
  potato: '🥔 Khoai tây (Potato)',
  corn: '🌽 Ngô ngọt (Corn)',
};

function cropLabel(key: string) {
  return CROP_LABELS[key.toLowerCase()] ?? key;
}

function fmt(iso: string) {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    time: d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };
}

/* ─────────────────────────── Component ─────────────────────── */
export default function HistoryPage() {
  const [items, setItems] = useState<HistoryListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filterQuality, setFilterQuality] = useState<'all' | 'fresh' | 'rotten'>('all');

  // Detail panel state
  const [detail, setDetail] = useState<ScanDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const PAGE_SIZE = 12;

  /* ── Fetch list ── */
  const fetchList = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/history?page=${p}&limit=${PAGE_SIZE}`);
      const data = await res.json();
      if (data.success) {
        setItems(data.data);
        setTotal(data.total);
        setPage(data.page);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchList(1); }, [fetchList]);

  /* ── Delete ── */
  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Xoá bản ghi #${id}?`)) return;
    await fetch(`/api/history?id=${id}`, { method: 'DELETE' });
    if (detail?.id === id) { setDetail(null); setPanelOpen(false); }
    fetchList(page);
  };

  /* ── Open detail ── */
  const openDetail = async (id: number) => {
    setDetailLoading(true);
    setPanelOpen(true);
    try {
      const res = await fetch(`/api/history/${id}`);
      const data = await res.json();
      if (data.success) setDetail(data.data);
    } finally {
      setDetailLoading(false);
    }
  };

  /* ── Filtered items (client-side search on loaded page) ── */
  const filtered = items.filter((item) => {
    const matchQ = filterQuality === 'all' || item.qualityStatus === filterQuality;
    const matchS =
      search.trim() === '' ||
      item.fruitType.toLowerCase().includes(search.toLowerCase()) ||
      cropLabel(item.fruitType).toLowerCase().includes(search.toLowerCase()) ||
      (item.province ?? '').toLowerCase().includes(search.toLowerCase());
    return matchQ && matchS;
  });

  const totalPages = Math.ceil(total / PAGE_SIZE);

  /* ─── UI ─────────────────────────────────────────── */
  return (
    <div className="min-h-screen" style={{ background: 'var(--lab-bg)', fontFamily: 'var(--font-sans)' }}>
      <Head>
        <title>Lịch Sử Quét — AgriScan AI</title>
        <meta name="description" content="Toàn bộ nhật ký kiểm định chất lượng nông sản của hệ thống AgriScan AI." />
      </Head>

      <AppNav />

      <main className="max-w-[1400px] mx-auto px-6 py-8">
        {/* ── Page Title ── */}
        <div className="mb-6 animate-fade-in-up">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Nhật Ký Kiểm Định</h1>
          <p className="text-sm text-slate-500 mt-1">
            Toàn bộ {total} bản ghi quét được lưu trong hệ thống.
          </p>
        </div>

        <div className={`flex gap-6 transition-all duration-300 ${panelOpen ? 'flex-row' : ''}`}>
          {/* ── LEFT: Table ── */}
          <div className={`flex-1 min-w-0 transition-all duration-300 ${panelOpen ? 'w-3/5' : 'w-full'}`}>
            {/* Filter bar */}
            <div className="lab-card p-4 mb-4 flex flex-wrap items-center gap-3">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px]">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Tìm kiếm loại quả, tỉnh thành…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 text-[13px] border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:ring-1 focus:ring-blue-500 outline-none transition font-medium text-slate-700 placeholder:text-slate-400"
                />
              </div>

              {/* Quality filter */}
              <div className="flex items-center gap-1.5">
                {(['all', 'fresh', 'rotten'] as const).map((q) => (
                  <button
                    key={q}
                    onClick={() => setFilterQuality(q)}
                    className={`px-3.5 py-2 rounded-lg text-[12px] font-semibold transition ${
                      filterQuality === q
                        ? q === 'all'
                          ? 'bg-slate-800 text-white'
                          : q === 'fresh'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {q === 'all' ? 'Tất cả' : q === 'fresh' ? '✓ Tươi ngon' : '✗ Hư hỏng'}
                  </button>
                ))}
              </div>

              {/* Refresh */}
              <button
                onClick={() => fetchList(page)}
                className="p-2.5 border border-slate-200 rounded-lg text-slate-500 hover:bg-slate-100 transition"
                title="Tải lại"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 8H18" />
                </svg>
              </button>

              <span
                className="text-[12px] text-slate-400 ml-auto"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {filtered.length} / {total} bản ghi
              </span>
            </div>

            {/* Table */}
            <div className="lab-card overflow-hidden">
              {loading ? (
                <div className="p-8 flex flex-col items-center gap-3 text-slate-400">
                  <svg className="w-7 h-7 animate-spin text-blue-500" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <span className="text-[13px] font-medium">Đang tải dữ liệu từ MySQL…</span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0H4" />
                  </svg>
                  <p className="text-[14px] font-semibold">Không tìm thấy bản ghi</p>
                  <p className="text-[12px] mt-1">Thử điều chỉnh bộ lọc hoặc thêm mẫu quét mới</p>
                </div>
              ) : (
                <>
                  {/* Table header */}
                  <div className="grid grid-cols-[40px_1fr_120px_110px_110px_110px_80px] gap-0 border-b border-slate-100 bg-slate-50/80">
                    {['#', 'Nông sản', 'Chất lượng', 'Tin cậy', 'Địa điểm', 'Thời gian', ''].map((h) => (
                      <div key={h} className="px-4 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        {h}
                      </div>
                    ))}
                  </div>

                  {/* Table rows */}
                  {filtered.map((item, idx) => {
                    const { date, time } = fmt(item.createdAt);
                    const isSelected = detail?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => openDetail(item.id)}
                        className={`grid grid-cols-[40px_1fr_120px_110px_110px_110px_80px] gap-0 border-b border-slate-100 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/60 border-l-2 border-l-blue-500'
                            : idx % 2 === 0
                            ? 'bg-white hover:bg-slate-50'
                            : 'bg-slate-50/40 hover:bg-slate-100/60'
                        }`}
                      >
                        {/* ID */}
                        <div className="px-4 py-3.5 flex items-center">
                          <span
                            className="text-[11px] text-slate-400 font-medium"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            {item.id}
                          </span>
                        </div>

                        {/* Crop */}
                        <div className="px-4 py-3.5 flex items-center gap-2.5 min-w-0">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm flex-shrink-0 ${
                            item.qualityStatus === 'fresh' ? 'bg-emerald-50' : 'bg-rose-50'
                          }`}>
                            {cropLabel(item.fruitType).split(' ')[0]}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-slate-800 truncate">
                              {cropLabel(item.fruitType).replace(/^[^\s]+\s/, '')}
                            </p>
                          </div>
                        </div>

                        {/* Quality badge */}
                        <div className="px-4 py-3.5 flex items-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            item.qualityStatus === 'fresh'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}>
                            {item.qualityStatus === 'fresh' ? '● Tươi' : '● Hỏng'}
                          </span>
                        </div>

                        {/* Confidence */}
                        <div className="px-4 py-3.5 flex items-center">
                          <div>
                            <div className="flex items-center gap-2">
                              <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${item.qualityStatus === 'fresh' ? 'bg-emerald-500' : 'bg-rose-500'}`}
                                  style={{ width: `${item.qualityConfidence}%` }}
                                />
                              </div>
                              <span
                                className="text-[11px] font-semibold text-slate-600"
                                style={{ fontFamily: 'var(--font-mono)' }}
                              >
                                {item.qualityConfidence.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Province */}
                        <div className="px-4 py-3.5 flex items-center">
                          <span className="text-[12px] text-slate-600 font-medium truncate">
                            {item.province ? `📍 ${item.province}` : '—'}
                          </span>
                        </div>

                        {/* Time */}
                        <div className="px-4 py-3.5 flex items-center">
                          <div>
                            <p className="text-[12px] font-semibold text-slate-700">{date}</p>
                            <p
                              className="text-[10px] text-slate-400 mt-0.5"
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {time}
                            </p>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="px-3 py-3.5 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => openDetail(item.id)}
                            className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50 transition"
                            title="Xem chi tiết"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          </button>
                          <button
                            onClick={(e) => handleDelete(item.id, e)}
                            className="p-1.5 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition"
                            title="Xoá"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="px-4 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between">
                  <span
                    className="text-[12px] text-slate-500"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    Trang {page} / {totalPages} · {total} bản ghi
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      disabled={page <= 1}
                      onClick={() => fetchList(page - 1)}
                      className="px-3 py-1.5 text-[12px] font-semibold border border-slate-200 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      ← Trước
                    </button>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      const p = Math.max(1, Math.min(totalPages - 4, page - 2)) + i;
                      return (
                        <button
                          key={p}
                          onClick={() => fetchList(p)}
                          className={`w-8 h-8 text-[12px] font-semibold rounded-lg transition ${
                            p === page ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                    <button
                      disabled={page >= totalPages}
                      onClick={() => fetchList(page + 1)}
                      className="px-3 py-1.5 text-[12px] font-semibold border border-slate-200 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      Sau →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── RIGHT: Detail Panel ── */}
          {panelOpen && (
            <div className="w-[420px] flex-shrink-0 animate-slide-in-right">
              <div className="lab-card overflow-hidden sticky top-24">
                {/* Panel header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/60">
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span className="text-[13px] font-bold text-slate-800 uppercase tracking-wide">
                      Chi Tiết Kiểm Định
                    </span>
                    {detail && (
                      <span
                        className="text-[11px] text-slate-400"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        #{detail.id}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => { setPanelOpen(false); setDetail(null); }}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {detailLoading ? (
                  <div className="p-10 flex flex-col items-center gap-3 text-slate-400">
                    <svg className="w-6 h-6 animate-spin text-blue-500" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span className="text-[13px] font-medium">Đang tải chi tiết…</span>
                  </div>
                ) : detail ? (
                  <div className="overflow-y-auto max-h-[calc(100vh-180px)]">
                    {/* Dual Images */}
                    <div className="p-4 grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase mb-1.5 text-center">Ảnh gốc</p>
                        <div className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
                          {detail.originalImage ? (
                            <>
                              <img src={detail.originalImage} alt="Original" className="w-full h-full object-cover" />
                              {/* HUD corners */}
                              <div className="absolute inset-0 p-2 pointer-events-none flex flex-col justify-between">
                                <div className="flex justify-between">
                                  <div className="w-3 h-3 border-t-2 border-l-2 border-emerald-400 rounded-tl" />
                                  <div className="w-3 h-3 border-t-2 border-r-2 border-emerald-400 rounded-tr" />
                                </div>
                                <div className="flex justify-between">
                                  <div className="w-3 h-3 border-b-2 border-l-2 border-emerald-400 rounded-bl" />
                                  <div className="w-3 h-3 border-b-2 border-r-2 border-emerald-400 rounded-br" />
                                </div>
                              </div>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400">Không có ảnh</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase mb-1.5 text-center">Grad-CAM</p>
                        <div className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
                          {detail.heatmapImage ? (
                            <>
                              <img src={detail.heatmapImage} alt="Heatmap" className="w-full h-full object-cover" />
                              <div className="absolute bottom-1.5 left-1.5 bg-black/60 backdrop-blur-sm px-1.5 py-0.5 rounded text-[8px] text-white font-semibold" style={{ fontFamily: 'var(--font-mono)' }}>
                                XAI
                              </div>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400">Không có ảnh</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Result badges */}
                    <div className="px-4 pb-4">
                      <div className="rounded-xl border overflow-hidden">
                        {/* Crop + Quality */}
                        <div className="grid grid-cols-2 divide-x divide-slate-100 bg-slate-50">
                          <div className="p-3 text-center">
                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Loại nông sản</p>
                            <p className="text-[14px] font-bold text-slate-800">{cropLabel(detail.fruitType)}</p>
                            <p
                              className="text-[11px] text-blue-600 font-semibold mt-0.5"
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {detail.fruitConfidence.toFixed(1)}% tin cậy
                            </p>
                          </div>
                          <div className="p-3 text-center">
                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Chất lượng</p>
                            <p className={`text-[14px] font-bold ${detail.qualityStatus === 'fresh' ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {detail.qualityStatus === 'fresh' ? '✓ Tươi ngon' : '✗ Hư hỏng'}
                            </p>
                            <p
                              className={`text-[11px] font-semibold mt-0.5 ${detail.qualityStatus === 'fresh' ? 'text-emerald-600' : 'text-rose-600'}`}
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {detail.qualityConfidence.toFixed(1)}%
                            </p>
                          </div>
                        </div>

                        {/* Quality bar */}
                        <div className="px-4 py-3 border-t border-slate-100 bg-white">
                          <div className="flex justify-between text-[11px] font-semibold mb-1.5">
                            <span className="text-emerald-600">Tươi {detail.qualityStatus === 'fresh' ? detail.qualityConfidence.toFixed(1) : (100 - detail.qualityConfidence).toFixed(1)}%</span>
                            <span className="text-rose-600">Hỏng {detail.qualityStatus === 'rotten' ? detail.qualityConfidence.toFixed(1) : (100 - detail.qualityConfidence).toFixed(1)}%</span>
                          </div>
                          <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                            <div
                              className="h-full bg-emerald-500 rounded-l-full transition-all"
                              style={{ width: `${detail.qualityStatus === 'fresh' ? detail.qualityConfidence : 100 - detail.qualityConfidence}%` }}
                            />
                            <div className="h-full bg-rose-400 flex-1 rounded-r-full" />
                          </div>
                        </div>

                        {/* Metadata chips */}
                        <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap gap-1.5">
                          {detail.province && (
                            <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">
                              📍 {detail.province}
                            </span>
                          )}
                          {detail.season && (
                            <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">
                              📅 Vụ {detail.season}
                            </span>
                          )}
                          {detail.weather && (
                            <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">
                              🌤 {detail.weather}
                            </span>
                          )}
                          {detail.temperature != null && (
                            <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">
                              🌡 {detail.temperature}°C
                            </span>
                          )}
                          {detail.humidity != null && (
                            <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">
                              💧 {detail.humidity}%
                            </span>
                          )}
                          <span className="text-[11px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-md font-medium" style={{ fontFamily: 'var(--font-mono)' }}>
                            {fmt(detail.createdAt).date} {fmt(detail.createdAt).time}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* AI Advice */}
                    {detail.advice && (
                      <div className="px-4 pb-5">
                        <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50/60 to-indigo-50/40 p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <div className="w-7 h-7 rounded-lg bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-600">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                              </svg>
                            </div>
                            <span className="text-[12px] font-bold text-blue-800 uppercase tracking-wide">Khuyến nghị AgriScan AI</span>
                          </div>
                          <div className="text-[12px] text-slate-700 leading-relaxed space-y-1.5">
                            {detail.advice.split('\n').filter(Boolean).map((line, i) => {
                              if (line.startsWith('🌿') || line.startsWith('⚠️') || line.startsWith('🌵') || line.startsWith('🍎') || line.startsWith('🍊') || line.startsWith('🍌') || line.startsWith('🥭') || line.startsWith('🍅') || line.startsWith('🥔') || line.startsWith('🌽') || line.startsWith('🌱')) {
                                return <p key={i} className="font-bold text-slate-900 text-[13px]">{line.replace(/\*\*/g, '')}</p>;
                              }
                              if (line.match(/^\d+\./)) {
                                return <p key={i} className="ml-2 text-slate-700">• {line.replace(/^\d+\.\s*/, '')}</p>;
                              }
                              return <p key={i} className="text-slate-600">{line.replace(/\*\*/g, '').replace(/\*/g, '').replace(/^[-]\s/, '')}</p>;
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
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
