/* eslint-disable no-nested-ternary -- Existing conditional dashboard rendering. */
import Head from 'next/head';
import { useCallback, useEffect, useState } from 'react';

import AppNav from '@/components/AppNav';

import type { DayStats } from './api/dashboard-stats';

/* ─────────────────────── Helpers ───────────────────── */
const CROP_LABELS: Record<string, string> = {
  apple: '🍎 Táo',
  banana: '🍌 Chuối',
  orange: '🍊 Cam',
  mango: '🥭 Xoài',
  dragon_fruit: '🌵 Thanh long',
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
          <circle
            cx={80}
            cy={80}
            r={R}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth={18}
          />
          {freshDash > 0 && (
            <circle
              cx={80}
              cy={80}
              r={R}
              fill="none"
              stroke="#10B981"
              strokeWidth={18}
              strokeDasharray={`${freshDash} ${C - freshDash}`}
              strokeDashoffset={C / 4}
              strokeLinecap="round"
              className="transition-all duration-700"
            />
          )}
          {rottenDash > 0 && (
            <circle
              cx={80}
              cy={80}
              r={R}
              fill="none"
              stroke="#EF4444"
              strokeWidth={18}
              strokeDasharray={`${rottenDash} ${C - rottenDash}`}
              strokeDashoffset={C / 4 - freshDash}
              strokeLinecap="round"
              className="transition-all duration-700"
            />
          )}
          <text
            x={80}
            y={74}
            textAnchor="middle"
            className="fill-slate-800"
            style={{ fontSize: 22, fontWeight: 800 }}
          >
            {freshPct.toFixed(0)}%
          </text>
          <text
            x={80}
            y={94}
            textAnchor="middle"
            className="fill-slate-400"
            style={{ fontSize: 11 }}
          >
            tươi ngon
          </text>
        </svg>
      </div>
      <div className="mt-2 flex items-center gap-5">
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-emerald-500" />
          <span className="text-[12px] font-semibold text-slate-600">
            Tươi {freshPct.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-rose-500" />
          <span className="text-[12px] font-semibold text-slate-600">
            Hỏng {rottenPct.toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  );
}

/* ── SVG Horizontal Bar ── */
function HBarChart({
  data,
}: {
  data: { label: string; fresh: number; rotten: number }[];
}) {
  const maxVal = Math.max(...data.map((d) => d.fresh + d.rotten), 1);
  return (
    <div className="space-y-3">
      {data.map((d) => {
        const total = d.fresh + d.rotten;
        const freshW = (d.fresh / maxVal) * 100;
        const rottenW = (d.rotten / maxVal) * 100;
        return (
          <div key={d.label} className="flex items-center gap-3">
            <span className="w-24 shrink-0 truncate text-[12px] font-semibold text-slate-700">
              {d.label}
            </span>
            <div className="flex h-5 flex-1 overflow-hidden rounded-full bg-slate-100">
              {d.fresh > 0 && (
                <div
                  className="flex h-full items-center justify-end bg-emerald-500 pr-1 transition-all duration-700"
                  style={{ width: `${freshW}%` }}
                >
                  {freshW > 12 && (
                    <span className="text-[9px] font-bold text-white">
                      {d.fresh}
                    </span>
                  )}
                </div>
              )}
              {d.rotten > 0 && (
                <div
                  className="flex h-full items-center justify-end bg-rose-500 pr-1 transition-all duration-700"
                  style={{ width: `${rottenW}%` }}
                >
                  {rottenW > 12 && (
                    <span className="text-[9px] font-bold text-white">
                      {d.rotten}
                    </span>
                  )}
                </div>
              )}
            </div>
            <span className="w-8 text-right font-mono text-[11px] font-bold text-slate-500">
              {total}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ── Stat Card ── */
function StatCard({
  label,
  value,
  sub,
  color,
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  color: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="lab-card animate-fade-in-up flex items-center gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <div
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${color}`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[12px] font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </p>
        <p className="text-[26px] font-bold leading-tight tracking-tight text-slate-900">
          {value}
        </p>
        {sub && (
          <p className="mt-0.5 text-[12px] font-medium text-slate-400">{sub}</p>
        )}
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
    .replace(
      /### (.*?)\n/g,
      '<h3 class="text-lg font-bold text-slate-800 mt-6 mb-2">$1</h3>'
    )
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/- (.*?)\n/g, '<li class="ml-4 mb-1 list-disc">$1</li>')
    .replace(/\n/g, '<br />');

  return (
    <div
      className="text-[14px] leading-relaxed text-slate-700"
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

  async function fetchAiReport(_statsData: DayStats) {
    setAiLoading(true);
    try {
      const res = await fetch('/api/dashboard-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: selectedDate }),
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
  }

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

  useEffect(() => {
    loadData(selectedDate);
  }, [selectedDate, loadData]);

  // Data for charts
  const cropBarData = stats
    ? Object.entries(stats.byCrop)
        .map(([k, v]) => ({
          label: CROP_LABELS[k] ?? k,
          fresh: v.fresh,
          rotten: v.rotten,
        }))
        .sort((a, b) => b.fresh + b.rotten - (a.fresh + a.rotten))
    : [];

  const topProvinces = stats
    ? Object.entries(stats.byProvince)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
    : [];

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <Head>
        <title>Dashboard Thống Kê Ngày & Tư Vấn AI — AgriScan</title>
      </Head>

      <AppNav />

      <main className="mx-auto max-w-[1200px] space-y-7 px-6 py-8">
        {/* ── Header & Date Picker ── */}
        <div className="animate-fade-in-up flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Thống kê dự đoán AI trong ngày
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Dữ liệu tổng hợp từ các trạm quét AgriScan.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-sm font-semibold text-slate-600">
              Chọn ngày:
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm outline-none focus:ring-2 focus:ring-blue-500"
              max={todayVN()}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20 text-blue-500">
            <svg
              className="h-8 w-8 animate-spin"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
          </div>
        ) : !stats ? (
          <div className="rounded-2xl border border-slate-100 bg-white py-20 text-center font-medium text-slate-500 shadow-sm">
            Không thể tải dữ liệu.
          </div>
        ) : stats.total === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white py-20 text-center font-medium text-slate-500 shadow-sm">
            Không có dữ liệu quét nào trong ngày {selectedDate}.
          </div>
        ) : (
          <>
            {/* ── KPI Cards ── */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <StatCard
                label="Tổng Mẫu Quét"
                value={stats.total}
                color="bg-blue-100 text-blue-600"
                icon={
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                    />
                  </svg>
                }
              />
              <StatCard
                label="Tươi Ngon"
                value={stats.fresh}
                sub={`${stats.freshPct}%`}
                color="bg-emerald-100 text-emerald-600"
                icon={
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                }
              />
              <StatCard
                label="Hư Hỏng"
                value={stats.rotten}
                sub={`${stats.rottenPct}%`}
                color="bg-rose-100 text-rose-600"
                icon={
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                }
              />
              <StatCard
                label="Nhiệt độ trung bình"
                value={
                  stats.avgTemperature ? `${stats.avgTemperature}°C` : '--'
                }
                color="bg-orange-100 text-orange-600"
                icon={
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                    />
                  </svg>
                }
              />
            </div>

            {/* ── Charts & AI Report ── */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Cột trái: Biểu đồ (2/3 chiều rộng) */}
              <div className="space-y-6 lg:col-span-1">
                {/* Tỉ lệ tươi hỏng */}
                <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                  <h2 className="mb-6 flex items-center gap-2 text-[14px] font-bold uppercase tracking-wide text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-blue-500"></span>
                    Tỉ Lệ Tươi / Hỏng
                  </h2>
                  <DonutChart fresh={stats.fresh} rotten={stats.rotten} />
                </div>

                {/* Phân bố loại quả */}
                <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                  <h2 className="mb-6 flex items-center gap-2 text-[14px] font-bold uppercase tracking-wide text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-violet-500"></span>
                    Loại Nông Sản
                  </h2>
                  {cropBarData.length > 0 ? (
                    <HBarChart data={cropBarData} />
                  ) : (
                    <p className="text-sm text-slate-400">Không có dữ liệu.</p>
                  )}
                </div>

                {/* Phân bố địa phương */}
                <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                  <h2 className="mb-6 flex items-center gap-2 text-[14px] font-bold uppercase tracking-wide text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-teal-500"></span>
                    Top Địa Phương
                  </h2>
                  {topProvinces.length > 0 ? (
                    <div className="space-y-4">
                      {topProvinces.map(([prov, count], i) => (
                        <div
                          key={prov}
                          className="flex items-center justify-between"
                        >
                          <span className="text-[13px] font-semibold text-slate-700">
                            {i + 1}. {prov}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-1 text-[12px] font-bold text-slate-600">
                            {count} mẫu
                          </span>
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
                <div className="relative h-full overflow-hidden rounded-2xl border-2 border-indigo-100 bg-white p-6 shadow-sm md:p-8">
                  {/* Decorative AI background */}
                  <div className="pointer-events-none absolute top-0 right-0 -mr-20 -mt-20 h-64 w-64 rounded-full bg-indigo-50 opacity-60 blur-3xl"></div>

                  <div className="relative z-10">
                    <div className="mb-6 flex items-start justify-between border-b border-slate-100 pb-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 text-white shadow-md">
                          <svg
                            className="h-5 w-5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.5}
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M13 10V3L4 14h7v7l9-11h-7z"
                            />
                          </svg>
                        </div>
                        <div>
                          <h2 className="text-[18px] font-bold tracking-tight text-slate-900">
                            AI CHUYÊN GIA NÔNG SẢN
                          </h2>
                          <p className="text-[12px] font-medium text-slate-500">
                            Báo cáo phân tích chuyên sâu cho ngày {selectedDate}
                          </p>
                        </div>
                      </div>

                      {/* <div className="text-[11px] font-bold px-3 py-1 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                        {aiReport && !aiReport.includes('Heuristics') ? 'Powered by Gemini AI' : 'Heuristics Engine'}
                      </div> */}
                    </div>

                    <div className="min-h-[400px]">
                      {aiLoading ? (
                        <div className="flex h-full flex-col items-center justify-center gap-4 py-20 text-indigo-500">
                          <svg
                            className="h-8 w-8 animate-spin"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                            />
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                            />
                          </svg>
                          <p className="animate-pulse text-sm font-semibold text-indigo-600">
                            Chờ chút, chuyên gia nông sản đang phân tích dữ
                            liệu...
                          </p>
                        </div>
                      ) : aiReport ? (
                        <div className="prose prose-sm max-w-none text-slate-700">
                          <MarkdownRenderer content={aiReport} />
                        </div>
                      ) : (
                        <p className="text-sm italic text-slate-500">
                          Chưa có báo cáo AI.
                        </p>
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
