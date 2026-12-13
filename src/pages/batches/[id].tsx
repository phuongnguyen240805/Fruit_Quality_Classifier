/* eslint-disable no-nested-ternary -- Compact label rendering for sample review states. */
import Link from 'next/link';
import { useRouter } from 'next/router';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useState } from 'react';

import AppNav from '@/components/AppNav';
import { FRUIT_LABELS } from '@/lib/domain';

interface Review {
  id: number;
  fruitType: string | null;
  qualityStatus: string | null;
  unsuitable: boolean;
  notes: string | null;
  createdAt: string;
  reviewer: { name: string | null };
}
interface Scan {
  id: number;
  createdAt: string;
  fruitType: string;
  qualityStatus: string;
  fruitConfidence: number;
  qualityConfidence: number;
  originalImage: string | null;
  heatmapImage: string | null;
  fruitModelVersion: string | null;
  qualityModelVersion: string | null;
  processStatus: string;
  reviewRequired: boolean;
  advice?: string | null;
  reviews: Review[];
}
interface Batch {
  id: number;
  code: string;
  name: string;
  fruitType: string;
  supplier: string | null;
  quantity: number;
  unit: string;
  receivedAt: string;
  status: string;
  notes: string | null;
  completedAt: string | null;
  rottenThreshold: number;
  scans: Scan[];
  owner: { name: string | null; email: string };
}
interface Stats {
  total: number;
  completed: number;
  reviewed: number;
  automatic: number;
  pendingReview: number;
  unsuitable: number;
  failed: number;
  processing: number;
  fresh: number;
  rotten: number;
  rottenPct: number | null;
  corrected: number;
  alert: boolean;
}
function fmt(value: string) {
  return new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}
function quality(value: string | null | undefined) {
  return value === 'fresh'
    ? 'Tươi'
    : value === 'rotten'
    ? 'Hỏng'
    : 'Chưa xác nhận';
}

function ReviewForm({
  scan,
  submit,
}: {
  scan: Scan;
  submit: (id: number, body: unknown) => Promise<void>;
}) {
  const latest = scan.reviews[0];
  const [unsuitable, setUnsuitable] = useState(latest?.unsuitable || false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await submit(scan.id, {
        fruitType: form.get('fruitType'),
        qualityStatus: form.get('qualityStatus'),
        unsuitable,
        notes: form.get('notes'),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được xác nhận');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="no-print mt-3 space-y-3 border-t pt-3" onSubmit={save}>
      <label className="block">
        <input
          type="checkbox"
          checked={unsuitable}
          onChange={(e) => setUnsuitable(e.target.checked)}
        />{' '}
        Ảnh không phù hợp
      </label>
      <div className="grid gap-3 md:grid-cols-2">
        <label>
          Loại quả xác nhận
          <select
            className="field"
            name="fruitType"
            disabled={unsuitable}
            defaultValue={latest?.fruitType || scan.fruitType}
          >
            {Object.entries(FRUIT_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Chất lượng xác nhận
          <select
            className="field"
            name="qualityStatus"
            disabled={unsuitable}
            defaultValue={latest?.qualityStatus || scan.qualityStatus}
          >
            <option value="fresh">Tươi</option>
            <option value="rotten">Hỏng</option>
          </select>
        </label>
      </div>
      <label className="block">
        Ghi chú{unsuitable && ' (bắt buộc)'}
        <textarea
          className="field"
          name="notes"
          maxLength={4000}
          required={unsuitable}
          defaultValue={latest?.notes || ''}
        />
      </label>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <button
        disabled={busy}
        className="rounded bg-blue-700 px-4 py-2 text-white"
      >
        {busy ? 'Đang lưu…' : latest ? 'Lưu điều chỉnh mới' : 'Xác nhận mẫu'}
      </button>
    </form>
  );
}

function BatchEdit({
  batch,
  save,
}: {
  batch: Batch;
  save: (body: unknown) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await save({
        action: 'update',
        code: form.get('code'),
        name: form.get('name'),
        fruitType: batch.fruitType,
        supplier: form.get('supplier'),
        quantity: Number(form.get('quantity')),
        unit: form.get('unit'),
        receivedAt: new Date(
          new Date(batch.receivedAt).getTime() + 7 * 3600_000
        )
          .toISOString()
          .slice(0, 10),
        notes: form.get('notes'),
        rottenThreshold: Number(form.get('threshold')),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được lô');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="no-print rounded border p-3">
      <summary>Sửa thông tin lô</summary>
      <form onSubmit={submit} className="mt-3 grid gap-3 md:grid-cols-2">
        <label>
          Mã lô
          <input
            className="field"
            name="code"
            defaultValue={batch.code}
            required
            maxLength={50}
            pattern="[A-Za-z0-9_-]{1,50}"
          />
        </label>
        <label>
          Tên lô
          <input
            className="field"
            name="name"
            defaultValue={batch.name}
            required
            maxLength={100}
          />
        </label>
        <label>
          Nguồn hàng
          <input
            className="field"
            name="supplier"
            defaultValue={batch.supplier || ''}
            maxLength={150}
          />
        </label>
        <label>
          Số lượng
          <input
            className="field"
            name="quantity"
            type="number"
            min={1}
            max={2147483647}
            defaultValue={batch.quantity}
            required
          />
        </label>
        <label>
          Đơn vị
          <input
            className="field"
            name="unit"
            defaultValue={batch.unit}
            required
            maxLength={30}
          />
        </label>
        <label>
          Ngưỡng cảnh báo (%)
          <input
            className="field"
            name="threshold"
            type="number"
            min={0}
            max={100}
            defaultValue={batch.rottenThreshold}
            required
          />
        </label>
        <label>
          Ghi chú
          <textarea
            className="field"
            name="notes"
            defaultValue={batch.notes || ''}
            maxLength={4000}
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <button
          className="self-end rounded bg-blue-700 p-2 text-white"
          disabled={busy}
        >
          {busy ? 'Đang lưu…' : 'Lưu thông tin lô'}
        </button>
      </form>
    </details>
  );
}

export default function BatchDetail() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [batch, setBatch] = useState<Batch | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('all');
  const load = useCallback(async () => {
    if (!id) return;
    const response = await fetch(`/api/batches/${id}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    setBatch(result.data);
    setStats(result.stats);
  }, [id]);
  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);
  async function review(scanId: number, body: unknown) {
    const response = await fetch(`/api/scans/${scanId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    await load();
  }
  async function complete() {
    if (
      !window.confirm(
        'Chốt lô? Sau khi chốt không thể thêm, xóa hoặc sửa xác nhận mẫu.'
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/batches/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'complete' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không chốt được lô');
    } finally {
      setBusy(false);
    }
  }
  async function remove(scanId: number) {
    if (!window.confirm('Xóa mẫu lỗi hoặc mẫu chưa xác nhận?')) return;
    try {
      const response = await fetch(`/api/history?id=${scanId}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được mẫu');
    }
  }
  return (
    <>
      <AppNav />
      <main className="batch-report lab-screen mx-auto max-w-6xl space-y-5 p-6">
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        {!batch || !stats ? (
          <p>Đang tải lô…</p>
        ) : (
          <>
            <h1 className="text-2xl font-bold">
              Phiếu kiểm tra chất lượng mẫu bằng hình ảnh
            </h1>
            <h2 className="text-xl">
              {batch.code} — {batch.name}
            </h2>
            <p>
              {FRUIT_LABELS[batch.fruitType]} · Nguồn:{' '}
              {batch.supplier || 'Chưa ghi'} · Số lượng lô: {batch.quantity}{' '}
              {batch.unit}
            </p>
            <p>
              Ngày nhập: {fmt(batch.receivedAt)} · Phụ trách:{' '}
              {batch.owner.name || batch.owner.email}
            </p>
            <p>
              Trạng thái:{' '}
              {batch.status === 'OPEN'
                ? 'Đang kiểm tra'
                : `Đã hoàn tất ${
                    batch.completedAt ? fmt(batch.completedAt) : ''
                  }`}
            </p>
            {batch.notes && (
              <p className="whitespace-pre-wrap">Ghi chú lô: {batch.notes}</p>
            )}
            <p className="rounded border border-amber-300 bg-amber-50 p-3">
              Thống kê chỉ áp dụng cho các mẫu đã kiểm tra, không tự đại diện
              toàn bộ lô. Đây không phải chứng nhận an toàn thực phẩm hoặc tiêu
              chuẩn xuất khẩu.
            </p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Tổng mẫu', stats.total],
                ['AI tự động', stats.automatic],
                ['Người dùng xác nhận', stats.reviewed],
                ['Chờ xác nhận', stats.pendingReview],
                ['Tươi (AI + xác nhận)', stats.fresh],
                ['Hỏng (AI + xác nhận)', stats.rotten],
                ['Không phù hợp', stats.unsuitable],
                ['Đã điều chỉnh so với AI', stats.corrected],
                ['Mẫu lỗi', stats.failed],
                ['Đang xử lý', stats.processing],
              ].map(([label, value]) => (
                <div key={label} className="rounded border bg-white p-3">
                  <p>{label}</p>
                  <strong className="text-xl">{value}</strong>
                </div>
              ))}
            </div>
            <p>
              Tỷ lệ hỏng trong mẫu phù hợp (AI + xác nhận):{' '}
              <strong>
                {stats.rottenPct === null
                  ? 'Chưa có dữ liệu'
                  : `${stats.rottenPct}%`}
              </strong>
            </p>
            {stats.alert && (
              <p role="status" className="font-bold text-red-700">
                Vượt ngưỡng quản lý {batch.rottenThreshold}%. Cần xem lại các
                mẫu và điều kiện của lô.
              </p>
            )}
            {batch.status === 'OPEN' && (
              <BatchEdit
                key={`${batch.id}-${batch.notes}-${batch.rottenThreshold}`}
                batch={batch}
                save={async (body) => {
                  const response = await fetch(`/api/batches/${id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                  });
                  const result = await response.json();
                  if (!response.ok) throw new Error(result.error);
                  await load();
                }}
              />
            )}
            <div className="no-print flex flex-wrap items-center gap-4">
              {batch.status === 'OPEN' && (
                <>
                  <Link href={`/?batch=${id}`}>Thêm ảnh vào lô</Link>
                  <button
                    disabled={
                      busy ||
                      stats.pendingReview > 0 ||
                      stats.processing > 0 ||
                      stats.failed > 0 ||
                      stats.fresh + stats.rotten === 0
                    }
                    onClick={complete}
                    className="rounded bg-blue-700 p-2 text-white disabled:opacity-50"
                  >
                    Chốt lô
                  </button>
                </>
              )}
              <a href={`/api/batches/${id}?format=csv`}>Tải CSV</a>
              <button
                onClick={() => {
                  setFilter('all');
                  requestAnimationFrame(() => {
                    Promise.all(
                      Array.from(document.images).map((image) => image.decode())
                    )
                      .then(() => window.print())
                      .catch(() =>
                        setError(
                          'Chưa tải được đầy đủ ảnh. Hãy tải lại trang trước khi in phiếu.'
                        )
                      );
                  });
                }}
              >
                In / Lưu PDF
              </button>
              <label>
                Lọc mẫu
                <select
                  className="field"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">Tất cả</option>
                  <option value="pending">Chờ xác nhận</option>
                  <option value="fresh">Tươi (AI + xác nhận)</option>
                  <option value="rotten">Hỏng (AI + xác nhận)</option>
                  <option value="failed">Lỗi</option>
                </select>
              </label>
            </div>
            {batch.scans
              .filter(
                (scan) =>
                  filter === 'all' ||
                  (filter === 'pending'
                    ? scan.processStatus === 'COMPLETED' &&
                      !scan.reviews.length &&
                      scan.reviewRequired
                    : filter === 'failed'
                    ? scan.processStatus === 'FAILED'
                    : !scan.reviews[0]?.unsuitable &&
                      (scan.reviews[0]?.qualityStatus ||
                        (!scan.reviewRequired ? scan.qualityStatus : null)) ===
                        filter)
              )
              .map((scan) => (
                <article
                  key={scan.id}
                  className="space-y-3 rounded border bg-white p-4"
                >
                  <h3 className="font-bold">
                    Mẫu #{scan.id} · {fmt(scan.createdAt)}
                  </h3>
                  <p>
                    Trạng thái xử lý:{' '}
                    {scan.processStatus === 'COMPLETED'
                      ? 'Hoàn thành'
                      : scan.processStatus === 'FAILED'
                      ? 'Lỗi'
                      : 'Đang xử lý'}
                  </p>
                  {scan.processStatus === 'COMPLETED' && (
                    <>
                      <p>
                        Dự đoán AI:{' '}
                        {FRUIT_LABELS[scan.fruitType] || scan.fruitType} (
                        {scan.fruitConfidence.toFixed(1)}%) ·{' '}
                        {quality(scan.qualityStatus)} (
                        {scan.qualityConfidence.toFixed(1)}%)
                      </p>
                      {scan.fruitType !== batch.fruitType && (
                        <p className="text-amber-800">
                          Loại AI dự đoán khác loại dự kiến của lô.
                        </p>
                      )}
                      <div className="grid max-w-xl grid-cols-2 gap-3">
                        {scan.originalImage && (
                          <img
                            src={scan.originalImage}
                            alt={`Ảnh mẫu ${scan.id}`}
                            loading="eager"
                          />
                        )}
                        {scan.heatmapImage && (
                          <img
                            src={scan.heatmapImage}
                            alt={`Grad-CAM cho ${quality(scan.qualityStatus)}`}
                            loading="eager"
                          />
                        )}
                      </div>
                      <p className="text-xs">
                        Mô hình: {scan.fruitModelVersion || 'Không ghi nhận'} /{' '}
                        {scan.qualityModelVersion || 'Không ghi nhận'}. Điểm đầu
                        ra chưa phải xác suất đúng đã hiệu chuẩn.
                      </p>
                      {scan.reviews[0] ? (
                        <div>
                          <p>
                            Xác nhận:{' '}
                            {scan.reviews[0].unsuitable
                              ? 'Ảnh không phù hợp'
                              : `${
                                  FRUIT_LABELS[scan.reviews[0].fruitType || '']
                                } · ${quality(scan.reviews[0].qualityStatus)}`}
                          </p>
                          <p>
                            {scan.reviews[0].reviewer.name} ·{' '}
                            {fmt(scan.reviews[0].createdAt)}
                          </p>
                          <p className="whitespace-pre-wrap">
                            {scan.reviews[0].notes}
                          </p>
                        </div>
                      ) : (
                        <p>
                          {scan.reviewRequired
                            ? 'Cần xem lại: điểm thấp hoặc lệch loại của lô.'
                            : 'AI tự động · chưa điều chỉnh bởi người dùng.'}
                        </p>
                      )}
                      {scan.advice && (
                        <p className="whitespace-pre-wrap">{scan.advice}</p>
                      )}
                      {batch.status === 'OPEN' && (
                        <details
                          open={scan.reviewRequired && !scan.reviews.length}
                        >
                          <summary className="no-print">
                            Xác nhận / điều chỉnh kết quả
                          </summary>
                          <ReviewForm
                            key={`${scan.id}-${scan.reviews[0]?.id || 0}`}
                            scan={scan}
                            submit={review}
                          />
                        </details>
                      )}
                    </>
                  )}
                  {batch.status === 'OPEN' &&
                    scan.processStatus !== 'PROCESSING' &&
                    !scan.reviews.length && (
                      <button
                        className="no-print text-red-700"
                        onClick={() => remove(scan.id)}
                      >
                        Xóa mẫu chưa xác nhận
                      </button>
                    )}
                </article>
              ))}
            {!batch.scans.length && (
              <p>Chưa có mẫu. Chọn “Thêm ảnh vào lô” để bắt đầu.</p>
            )}
          </>
        )}
      </main>
    </>
  );
}
