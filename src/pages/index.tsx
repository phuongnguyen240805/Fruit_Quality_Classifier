/* eslint-disable no-await-in-loop, no-restricted-syntax -- Sequential queue bounds AI memory usage. */
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';

import AppNav from '@/components/AppNav';
import { FRUIT_LABELS } from '@/lib/domain';
import type { ModelCapabilities } from '@/lib/flaskClient';

interface Item {
  id: number;
  file: File;
  status: string;
  error?: string;
  result?: {
    scanId: number;
    fruitType: string;
    qualityStatus: string;
    fruitConfidence: number;
    qualityConfidence: number;
    originalImage: string;
    heatmapImage: string;
  };
}
export default function Index() {
  const router = useRouter();
  const [batches, setBatches] = useState<
    { id: number; code: string; fruitType: string }[]
  >([]);
  const [batchId, setBatchId] = useState('');
  const [capabilities, setCapabilities] = useState<ModelCapabilities | null>(
    null
  );
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const running = useRef(false);
  useEffect(() => {
    Promise.all([
      fetch('/api/batches').then(async (r) => {
        if (!r.ok) throw new Error('Không tải được lô');
        return r.json();
      }),
      fetch('/api/models').then(async (r) => {
        if (!r.ok) throw new Error('AI chưa sẵn sàng');
        return r.json();
      }),
    ])
      .then(([list, models]) => {
        setBatches(
          list.data.filter((b: { status: string }) => b.status === 'OPEN')
        );
        setCapabilities(models.data);
      })
      .catch((err) => setError(err.message));
  }, []);
  useEffect(() => {
    if (typeof router.query.batch === 'string') setBatchId(router.query.batch);
  }, [router.query.batch]);
  async function scan() {
    if (running.current || !batchId) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      for (const item of items.filter(
        (value) => value.status === 'idle' || value.status === 'failed'
      )) {
        setItems((previous) =>
          previous.map((value) =>
            value.id === item.id
              ? { ...value, status: 'processing', error: undefined }
              : value
          )
        );
        const form = new FormData();
        form.append('file', item.file);
        form.append('batch_id', batchId);
        try {
          const response = await fetch('/api/predict', {
            method: 'POST',
            body: form,
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error);
          setItems((previous) =>
            previous.map((value) =>
              value.id === item.id
                ? { ...value, status: 'completed', result }
                : value
            )
          );
        } catch (err) {
          setItems((previous) =>
            previous.map((value) =>
              value.id === item.id
                ? {
                    ...value,
                    status: 'failed',
                    error: err instanceof Error ? err.message : 'Quét lỗi',
                  }
                : value
            )
          );
        }
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  const selected = batches.find((batch) => String(batch.id) === batchId);
  const supported =
    !!selected &&
    !!capabilities?.supported_fruits.includes(selected.fruitType) &&
    !!capabilities.quality_supported_fruits.includes(selected.fruitType);
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-6xl space-y-5 p-6">
        <h1 className="text-2xl font-bold">Quét mẫu trái cây</h1>
        <p>
          Chụp một loại trái cây chính trong mỗi ảnh. Dự đoán AI cần được xác
          nhận trong lô.
        </p>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <label>
          Lô đang kiểm tra
          <select
            className="field"
            disabled={busy || items.some((item) => item.status === 'completed')}
            value={batchId}
            onChange={(e) => setBatchId(e.target.value)}
          >
            <option value="">Chọn lô</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.code} — {FRUIT_LABELS[batch.fruitType]}
              </option>
            ))}
          </select>
        </label>
        {capabilities && (
          <p>
            Loại mô hình đang hỗ trợ:{' '}
            {capabilities.supported_fruits
              .map((key) => FRUIT_LABELS[key])
              .join(', ')}
            .{' '}
            {capabilities.review_required &&
              'Mô hình đang chờ đánh giá xác nhận.'}
          </p>
        )}
        {selected && !supported && (
          <p role="alert">
            Loại của lô chưa được mô hình hiện tại hỗ trợ. Xoài và thanh long
            chỉ được bật sau khi triển khai mô hình mới.
          </p>
        )}
        <label className="block">
          Chọn ảnh JPEG, PNG hoặc WEBP (tối đa 10 MB/ảnh)
          <input
            className="field"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={busy}
            onChange={(event) => {
              const input = event.currentTarget;
              const files = Array.from(event.target.files || []);
              if (
                files.some(
                  (file) =>
                    file.size > 10 * 1024 * 1024 ||
                    !['image/jpeg', 'image/png', 'image/webp'].includes(
                      file.type
                    )
                )
              ) {
                setError('Có ảnh không đúng định dạng hoặc vượt 10 MB');
                input.value = '';
                return;
              }
              setItems((previous) => [
                ...previous,
                ...files.map((file) => {
                  sequence.current += 1;
                  return { id: sequence.current, file, status: 'idle' };
                }),
              ]);
              input.value = '';
            }}
          />
        </label>
        <div className="flex gap-4">
          <button
            className="rounded bg-blue-700 p-2 text-white disabled:opacity-50"
            disabled={
              busy ||
              !supported ||
              !items.some((item) => ['idle', 'failed'].includes(item.status))
            }
            onClick={scan}
          >
            {busy ? 'Đang phân tích…' : 'Phân tích / thử lại ảnh lỗi'}
          </button>
          <button disabled={busy} onClick={() => setItems([])}>
            Xóa hàng đợi
          </button>
          {batchId && (
            <Link href={`/batches/${batchId}`}>
              Xem lô và xác nhận kết quả →
            </Link>
          )}
        </div>
        <p className="text-sm">
          Nếu thử lại thành công, mở lô để xóa bản ghi lỗi trước đó trước khi
          chốt lô.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <article
              key={item.id}
              className="space-y-3 rounded border bg-white p-4"
            >
              <h2 className="break-all font-bold">{item.file.name}</h2>
              <p>
                {
                  (
                    {
                      idle: 'Chờ xử lý',
                      processing: 'Đang xử lý',
                      completed: 'Hoàn thành',
                      failed: 'Thất bại',
                    } as Record<string, string>
                  )[item.status]
                }
              </p>
              {item.error && (
                <p role="alert" className="text-red-700">
                  {item.error}
                </p>
              )}
              {item.result && (
                <>
                  <p>
                    {FRUIT_LABELS[item.result.fruitType]} (
                    {item.result.fruitConfidence.toFixed(1)}%) ·{' '}
                    {item.result.qualityStatus === 'fresh' ? 'Tươi' : 'Hỏng'} (
                    {item.result.qualityConfidence.toFixed(1)}%)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <img src={item.result.originalImage} alt="Ảnh mẫu" />
                    <img
                      src={item.result.heatmapImage}
                      alt={`Grad-CAM cho dự đoán ${item.result.qualityStatus}`}
                    />
                  </div>
                  <p className="text-sm">
                    Điểm mô hình chưa được hiệu chuẩn thành xác suất đúng.
                    Grad-CAM chỉ minh họa vùng ảnh ảnh hưởng đến đầu ra.
                  </p>
                </>
              )}
            </article>
          ))}
        </div>
      </main>
    </>
  );
}
