import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import AppNav from '@/components/AppNav';
import LabIcon from '@/components/LabIcon';
import { FRUIT_LABELS } from '@/lib/domain';

interface Row {
  id: number;
  code: string;
  name: string;
  fruitType: string;
  status: string;
  createdAt: string;
  stats: {
    total: number;
    fresh: number;
    rotten: number;
    rottenPct: number | null;
    pendingReview: number;
    alert: boolean;
  };
}
interface Report {
  rows: Row[];
  totals: {
    samples: number;
    automatic: number;
    fresh: number;
    rotten: number;
    pending: number;
    unsuitable: number;
    corrected: number;
    alerts: number;
  };
  byFruit: Record<string, { fresh: number; rotten: number }>;
}
function day(offset = 0) {
  return new Date(Date.now() + 7 * 3600_000 + offset * 24 * 3600_000)
    .toISOString()
    .slice(0, 10);
}
export default function DashboardPage() {
  const [from, setFrom] = useState(day(-29));
  const [to, setTo] = useState(day());
  const [fruit, setFruit] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const currentRequest = useRef(0);
  const load = useCallback(async () => {
    currentRequest.current += 1;
    const requestNumber = currentRequest.current;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        `/api/inspection-stats?${new URLSearchParams({ from, to, fruit })}`
      );
      const result = await response.json();
      if (requestNumber !== currentRequest.current) return;
      if (!response.ok) throw new Error(result.error);
      setReport(result.data);
    } catch (err) {
      if (requestNumber !== currentRequest.current) return;
      setReport(null);
      setError(err instanceof Error ? err.message : 'Không tải được thống kê');
    } finally {
      if (requestNumber === currentRequest.current) setBusy(false);
    }
  }, [from, to, fruit]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <>
      <AppNav />
      <main className="lab-screen space-y-6">
        <div className="lab-page-heading animate-fade-in-up">
          <div>
            <span className="lab-eyebrow">INSPECTION ANALYTICS</span>
            <h1>Thống kê kết quả phân loại</h1>
            <p>
              Lọc theo ngày tạo lô (giờ Việt Nam), tối đa 366 ngày. Loại quả
              trong bộ lọc là loại dự kiến của lô.
            </p>
          </div>
          <span className="lab-tag">
            <LabIcon name="check" /> AI tự động + người xác nhận
          </span>
        </div>
        <div className="lab-card flex flex-wrap items-end gap-4 p-5">
          <label>
            Từ ngày
            <input
              type="date"
              className="field"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              className="field"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          <label>
            Loại quả dự kiến
            <select
              className="field"
              value={fruit}
              onChange={(event) => setFruit(event.target.value)}
            >
              <option value="">Tất cả</option>
              {Object.entries(FRUIT_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            className="lab-button lab-button-primary"
            onClick={load}
            disabled={busy}
          >
            Làm mới
          </button>
        </div>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        {busy && <p>Đang tải thống kê…</p>}
        {report && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Lô trong kỳ', report.rows.length],
                ['Mẫu đã tải', report.totals.samples],
                ['Tươi (AI + xác nhận)', report.totals.fresh],
                ['Hỏng (AI + xác nhận)', report.totals.rotten],
                ['Chờ xác nhận', report.totals.pending],
                ['AI tự động', report.totals.automatic],
                ['Ảnh không phù hợp', report.totals.unsuitable],
                ['Đã sửa kết quả AI', report.totals.corrected],
                ['Lô vượt ngưỡng', report.totals.alerts],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="lab-card lab-stat-card animate-fade-in-up"
                >
                  <span className="lab-stat-icon">
                    <LabIcon
                      name={label === 'Lô trong kỳ' ? 'batch' : 'chart'}
                    />
                  </span>
                  <div>
                    <p>{label}</p>
                    <strong>{value}</strong>
                  </div>
                </div>
              ))}
            </div>
            <div className="lab-distribution-grid">
              <section className="lab-card lab-panel animate-fade-in-up">
                <h2 className="lab-panel-title">
                  <LabIcon name="chart" /> Tỷ lệ mẫu được sử dụng
                </h2>
                <div className="lab-donut">
                  <div
                    className="lab-donut-ring"
                    role="img"
                    aria-label={`${report.totals.fresh} mẫu tươi, ${report.totals.rotten} mẫu hỏng`}
                    style={{
                      background:
                        report.totals.fresh + report.totals.rotten
                          ? `conic-gradient(#10b981 ${
                              (100 * report.totals.fresh) /
                              (report.totals.fresh + report.totals.rotten)
                            }%, #f43f5e 0)`
                          : '#e2e8f0',
                    }}
                  >
                    <span>
                      <strong>
                        {report.totals.fresh + report.totals.rotten}
                      </strong>
                      <small>Mẫu phù hợp</small>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <span className="lab-tag">
                      🟢 {report.totals.fresh} tươi
                    </span>
                    <span className="lab-tag">
                      🔴 {report.totals.rotten} hỏng
                    </span>
                  </div>
                </div>
              </section>
              <section className="lab-card lab-panel animate-fade-in-up">
                <h2 className="lab-panel-title">
                  <LabIcon name="chart" />
                  Phân bố theo loại quả phân loại
                </h2>
                {Object.entries(report.byFruit).map(([key, count]) => (
                  <div key={key} className="mb-4">
                    <p className="mb-2 text-xs font-semibold text-slate-600">
                      {FRUIT_LABELS[key]} — {count.fresh} tươi / {count.rotten}{' '}
                      hỏng
                    </p>
                    <div
                      className="flex h-4 overflow-hidden rounded bg-slate-100"
                      role="img"
                      aria-label={`${FRUIT_LABELS[key]}: ${count.fresh} tươi, ${count.rotten} hỏng`}
                    >
                      <span
                        className="bg-emerald-500 transition-all duration-700"
                        style={{
                          width: `${
                            (100 * count.fresh) /
                            (count.fresh + count.rotten || 1)
                          }%`,
                        }}
                      />
                      <span
                        className="bg-rose-500 transition-all duration-700"
                        style={{
                          width: `${
                            (100 * count.rotten) /
                            (count.fresh + count.rotten || 1)
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
                {!Object.keys(report.byFruit).length && (
                  <p>Chưa có mẫu phù hợp.</p>
                )}
              </section>
            </div>
            <section className="lab-card lab-panel overflow-x-auto">
              <h2 className="lab-panel-title">
                <LabIcon name="batch" /> So sánh các lô
              </h2>
              <table className="w-full border-collapse bg-white text-left text-xs">
                <thead>
                  <tr>
                    <th className="border p-2">Lô</th>
                    <th className="border p-2">Loại dự kiến</th>
                    <th className="border p-2">Mẫu</th>
                    <th className="border p-2">Tươi / hỏng</th>
                    <th className="border p-2">Tỷ lệ hỏng (AI + xác nhận)</th>
                    <th className="border p-2">Còn chờ</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={row.id}>
                      <td className="border p-2">
                        <Link href={`/batches/${row.id}`}>
                          {row.code} — {row.name}
                        </Link>
                      </td>
                      <td className="border p-2">
                        {FRUIT_LABELS[row.fruitType]}
                      </td>
                      <td className="border p-2">{row.stats.total}</td>
                      <td className="border p-2">
                        {row.stats.fresh} / {row.stats.rotten}
                      </td>
                      <td className="border p-2">
                        {row.stats.rottenPct === null
                          ? 'Chưa có dữ liệu'
                          : `${row.stats.rottenPct}%`}
                        {row.stats.alert && ' · Vượt ngưỡng'}
                      </td>
                      <td className="border p-2">{row.stats.pendingReview}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!report.rows.length && <p>Không có lô trong khoảng đã chọn.</p>}
            </section>
            <p className="text-sm">
              Các tỷ lệ gồm mẫu AI tự động và mẫu người dùng xác nhận; kết quả
              người dùng ưu tiên khi điều chỉnh. So sánh cần xét số mẫu, cách
              lấy mẫu và loại trái cây; không suy rộng thành kết luận cho toàn
              bộ lô.
            </p>
          </>
        )}
      </main>
    </>
  );
}
