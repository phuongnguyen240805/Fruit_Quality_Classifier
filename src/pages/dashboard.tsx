import { useState, useEffect, useCallback } from 'react';
import Head from 'next/head';
import AppNav from '@/components/AppNav';
import type { DayStats } from './api/dashboard-stats';

/* ─────────────────────── Helpers ───────────────────── */
const CROP_LABELS: Record<string, string> = {
  apple: '🍎 Táo',
  banana: '🍌 Chuối',
  orange: '🍊 Cam',
  mango: '🥭 Xoài',
  tomato: '🍅 Cà chua',
  dragon_fruit: '🌵 Thanh long',
  potato: '🥔 Khoai tây',
  corn: '🌽 Ngô ngọt',
};

function todayVN(): string {
  const now = new Date();
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.toISOString().slice(0, 10);
}

/* ── SVG Donut Chart ── */
function DonutChart({ fresh, rotten }: { fresh: number; rotten: number }) {
  const total = fresh + rotten || 1;
  const freshPct = (fresh / total) * 100;
  const rottenPct = (rotten / total) * 100;
  const R = 54;
  const C = 2 * Math.PI * R;
  const freshDash = (freshPct / 100) * C;
  const rottenDash = (rottenPct / 100) * C;

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <svg width={160} height={160} viewBox="0 0 160 160">
          <circle cx={80} cy={80} r={R} fill="none" stroke="#F1F5F9" strokeWidth={18} />
          {freshDash > 0 && (
            <circle
              cx={80} cy={80} r={R} fill="none"
              stroke="#10B981" strokeWidth={18}
              strokeDasharray={`${freshDash} ${C - freshDash}`}
              strokeDashoffset={C / 4}
              strokeLinecap="round"
              className="transition-all duration-700"
            />
          )}
          {rottenDash > 0 && (
            <circle
              cx={80} cy={80} r={R} fill="none"
              stroke="#EF4444" strokeWidth={18}
              strokeDasharray={`${rottenDash} ${C - rottenDash}`}
              strokeDashoffset={C / 4 - freshDash}
              strokeLinecap="round"
              className="transition-all duration-700"
            />
          )}
          <text x={80} y={74} textAnchor="middle" className="fill-slate-800" style={{ fontSize: 22, fontWeight: 800 }}>
            {freshPct.toFixed(0)}%
          </text>
          <text x={80} y={94} textAnchor="middle" className="fill-slate-400" style={{ fontSize: 11 }}>
            tươi ngon
          </text>
        </svg>
      </div>
      <div className="flex items-center gap-5 mt-2">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
          <span className="text-[12px] font-semibold text-slate-600">Tươi {freshPct.toFixed(1)}%</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-rose-500 inline-block" />
          <span className="text-[12px] font-semibold text-slate-600">Hỏng {rottenPct.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
}

/* ── SVG Horizontal Bar ── */
function HBarChart({ data }: { data: { label: string; fresh: number; rotten: number }[] }) {
  const maxVal = Math.max(...data.map((d) => d.fresh + d.rotten), 1);
  return (
    <div className="space-y-3">
      {data.map((d) => {
        const total = d.fresh + d.rotten;
        const freshW = (d.fresh / maxVal) * 100;
        const rottenW = (d.rotten / maxVal) * 100;
        return (
          <div key={d.label} className="flex items-center gap-3">
            <span className="text-[12px] font-semibold text-slate-700 w-24 flex-shrink-0 truncate">{d.label}</span>
            <div className="flex-1 flex h-5 rounded-full overflow-hidden bg-slate-100">
              {d.fresh > 0 && (
                <div className="h-full bg-emerald-500 transition-all duration-700 flex items-center justify-end pr-1" style={{ width: `${freshW}%` }}>
                  {freshW > 12 && <span className="text-[9px] font-bold text-white">{d.fresh}</span>}
                </div>
              )}
              {d.rotten > 0 && (
                <div className="h-full bg-rose-500 transition-all duration-700 flex items-center justify-end pr-1" style={{ width: `${rottenW}%` }}>
                  {rottenW > 12 && <span className="text-[9px] font-bold text-white">{d.rotten}</span>}
                </div>
              )}
            </div>
            <span className="text-[11px] font-bold text-slate-500 w-8 text-right font-mono">{total}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ── Stat Card ── */
function StatCard({ label, value, sub, color, icon }: { label: string; value: string | number; sub?: string; color: string; icon: React.ReactNode }) {
  return (
    <div className="lab-card p-5 flex items-center gap-4 animate-fade-in-up bg-white rounded-2xl shadow-sm border border-slate-100">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
        <p className="text-[26px] font-bold text-slate-900 leading-tight tracking-tight">{value}</p>
        {sub && <p className="text-[12px] text-slate-400 font-medium mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

/* ── AI Advisory Markdown Parser ── */
// Một component nhỏ để render markdown trả về từ Gemini
function MarkdownRenderer({ content }: { content: string }) {
  // Rất đơn giản, thay thế \n bằng <br>, **text** bằng <strong>, ### bằng <h3>, v.v.
  // Trong dự án thực tế nên dùng thư viện 'react-markdown'
  const html = content
    .replace(/### (.*?)\n/g, '<h3 class="text-lg font-bold text-slate-800 mt-6 mb-2">$1</h3>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/- (.*?)\n/g, '<li class="ml-4 mb-1 list-disc">$1</li>')
    .replace(/\n/g, '<br />');

  return (
    <div 
      className="text-slate-700 text-[14px] leading-relaxed" 
      dangerouslySetInnerHTML={{ __html: html }} 
    />
  );
}

/* ─────────────────────── Page ───────────────────────── */
export default function DashboardPage() {
  const [selectedDate, setSelectedDate] = useState<string>(todayVN());
  const [stats, setStats] = useState<DayStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadData = useCallback(async (date: string) => {
    setLoading(true);
    setAiReport(null); // Clear old report
    try {
      const res = await fetch(`/api/dashboard-stats?date=${date}`);
      const data = await res.json();
      if (data.success) {
        setStats(data.data);
        fetchAiReport(data.data); // Trigger AI call
      } else {
        setStats(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAiReport = async (statsData: DayStats) => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/dashboard-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stats: statsData }),
      });
      const data = await res.json();
      if (data.success) {
        setAiReport(data.report);
      }
    } catch (err) {
      console.error('AI Error:', err);
      setAiReport('Lỗi kết nối đến dịch vụ AI. Vui lòng thử lại sau.');
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => { loadData(selectedDate); }, [selectedDate, loadData]);

  // Data for charts
  const cropBarData = stats
    ? Object.entries(stats.byCrop)
        .map(([k, v]) => ({ label: CROP_LABELS[k] ?? k, fresh: v.fresh, rotten: v.rotten }))
        .sort((a, b) => b.fresh + b.rotten - (a.fresh + a.rotten))
    : [];

  const topProvinces = stats
    ? Object.entries(stats.byProvince).sort((a, b) => b[1] - a[1]).slice(0, 5)
    : [];

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <Head>
        <title>Dashboard Thống Kê Ngày & Tư Vấn AI — AgriScan</title>
      </Head>

      <AppNav />

      <main className="max-w-[1200px] mx-auto px-6 py-8 space-y-7">
        
        {/* ── Header & Date Picker ── */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fade-in-up">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Thống Kê Trong Ngày</h1>
            <p className="text-sm text-slate-500 mt-1">Dữ liệu tổng hợp từ các trạm quét AgriScan.</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-sm font-semibold text-slate-600">Chọn ngày:</label>
            <input 
              type="date" 
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-semibold text-slate-700 bg-white focus:ring-2 focus:ring-blue-500 outline-none shadow-sm"
              max={todayVN()}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20 text-blue-500">
            <svg className="w-8 h-8 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
          </div>
        ) : !stats ? (
          <div className="text-center py-20 text-slate-500 font-medium bg-white rounded-2xl border border-slate-100 shadow-sm">
            Không thể tải dữ liệu.
          </div>
        ) : stats.total === 0 ? (
          <div className="text-center py-20 text-slate-500 font-medium bg-white rounded-2xl border border-slate-100 shadow-sm">
            Không có dữ liệu quét nào trong ngày {selectedDate}.
          </div>
        ) : (
          <>
            {/* ── KPI Cards ── */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Tổng Mẫu Quét" value={stats.total} color="bg-blue-100 text-blue-600" 
                icon={<svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>} />
              <StatCard label="Tươi Ngon" value={stats.fresh} sub={`${stats.freshPct}%`} color="bg-emerald-100 text-emerald-600" 
                icon={<svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>} />
              <StatCard label="Hư Hỏng" value={stats.rotten} sub={`${stats.rottenPct}%`} color="bg-rose-100 text-rose-600" 
                icon={<svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>} />
              <StatCard label="Nhiệt độ trung bình" value={stats.avgTemperature ? `${stats.avgTemperature}°C` : '--'} color="bg-orange-100 text-orange-600" 
                icon={<svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>} />
            </div>

            {/* ── Charts & AI Report ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Cột trái: Biểu đồ (2/3 chiều rộng) */}
              <div className="lg:col-span-1 space-y-6">
                
                {/* Tỉ lệ tươi hỏng */}
                <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
                  <h2 className="text-[14px] font-bold text-slate-800 uppercase tracking-wide mb-6 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    Tỉ Lệ Tươi / Hỏng
                  </h2>
                  <DonutChart fresh={stats.fresh} rotten={stats.rotten} />
                </div>

                {/* Phân bố loại quả */}
                <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
                  <h2 className="text-[14px] font-bold text-slate-800 uppercase tracking-wide mb-6 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-violet-500"></span>
                    Loại Nông Sản
                  </h2>
                  {cropBarData.length > 0 ? (
                    <HBarChart data={cropBarData} />
                  ) : (
                    <p className="text-sm text-slate-400">Không có dữ liệu.</p>
                  )}
                </div>

                {/* Phân bố địa phương */}
                <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
                  <h2 className="text-[14px] font-bold text-slate-800 uppercase tracking-wide mb-6 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-teal-500"></span>
                    Top Địa Phương
                  </h2>
                  {topProvinces.length > 0 ? (
                    <div className="space-y-4">
                      {topProvinces.map(([prov, count], i) => (
                        <div key={prov} className="flex items-center justify-between">
                          <span className="text-[13px] font-semibold text-slate-700">{i + 1}. {prov}</span>
                          <span className="text-[12px] font-bold bg-slate-100 px-2 py-1 rounded text-slate-600">{count} mẫu</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400">Không có dữ liệu.</p>
                  )}
                </div>
              </div>

              {/* Cột phải: AI Advisory (2/3 chiều rộng) */}
              <div className="lg:col-span-2">
                <div className="bg-white rounded-2xl p-6 md:p-8 border-2 border-indigo-100 shadow-sm relative overflow-hidden h-full">
                  {/* Decorative AI background */}
                  <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50 rounded-full blur-3xl -mr-20 -mt-20 opacity-60 pointer-events-none"></div>
                  
                  <div className="relative z-10">
                    <div className="flex items-start justify-between mb-6 border-b border-slate-100 pb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-md">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                        </div>
                        <div>
                          <h2 className="text-[18px] font-bold text-slate-900 tracking-tight">AI CHUYÊN GIA NÔNG SẢN</h2>
                          <p className="text-[12px] text-slate-500 font-medium">Báo cáo phân tích chuyên sâu cho ngày {selectedDate}</p>
                        </div>
                      </div>
                      
                      {/* <div className="text-[11px] font-bold px-3 py-1 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                        {aiReport && !aiReport.includes('Heuristics') ? 'Powered by Gemini AI' : 'Heuristics Engine'}
                      </div> */}
                    </div>

                    <div className="min-h-[400px]">
                      {aiLoading ? (
                        <div className="flex flex-col items-center justify-center h-full py-20 text-indigo-500 gap-4">
                          <svg className="w-8 h-8 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                          <p className="text-sm font-semibold animate-pulse text-indigo-600">Chờ chút, chuyên gia nông sản đang phân tích dữ liệu...</p>
                        </div>
                      ) : aiReport ? (
                        <div className="prose prose-sm max-w-none text-slate-700">
                          <MarkdownRenderer content={aiReport} />
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500 italic">Chưa có báo cáo AI.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
