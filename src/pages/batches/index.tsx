/* eslint-disable no-underscore-dangle -- Prisma returns the relation count in _count. */
import Link from 'next/link';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useState } from 'react';

import AppNav from '@/components/AppNav';
import LabIcon from '@/components/LabIcon';
import { FRUIT_LABELS } from '@/lib/domain';

interface BatchItem {
  id: number;
  code: string;
  name: string;
  fruitType: string;
  status: string;
  _count: { scans: number };
}
export default function Batches() {
  const [items, setItems] = useState<BatchItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/batches');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setItems(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được dữ liệu');
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const element = event.currentTarget;
    const form = new FormData(element);
    try {
      const response = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: form.get('code'),
          name: form.get('name'),
          fruitType: form.get('fruitType'),
          supplier: form.get('supplier'),
          quantity: Number(form.get('quantity')),
          unit: form.get('unit'),
          receivedAt: form.get('receivedAt'),
          notes: form.get('notes'),
          rottenThreshold: Number(form.get('threshold')),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      element.reset();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được lô');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <AppNav />
      <main className="lab-screen space-y-6">
        <div className="lab-page-heading animate-fade-in-up">
          <div>
            <span className="lab-eyebrow">BATCH INSPECTION</span>
            <h1>Quản lý lô hàng</h1>
            <p>
              Mỗi ảnh là một mẫu. Kết quả mẫu không đại diện tự động cho toàn bộ
              lô.
            </p>
          </div>
          <span className="lab-tag">
            <LabIcon name="batch" /> {items.length} lô gần nhất
          </span>
        </div>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <details className="lab-card animate-fade-in-up p-5">
          <summary className="cursor-pointer font-bold">Tạo lô hàng</summary>
          <form onSubmit={create} className="mt-4 grid gap-4 md:grid-cols-2">
            <label>
              Mã lô
              <input
                className="field"
                name="code"
                required
                pattern="[A-Za-z0-9_-]{1,50}"
                maxLength={50}
              />
            </label>
            <label>
              Tên lô
              <input className="field" name="name" required maxLength={100} />
            </label>
            <label>
              Loại quả dự kiến
              <select className="field" name="fruitType">
                {Object.entries(FRUIT_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nguồn hàng
              <input className="field" name="supplier" maxLength={150} />
            </label>
            <label>
              Số lượng
              <input
                className="field"
                type="number"
                name="quantity"
                min={1}
                step={1}
                required
              />
            </label>
            <label>
              Đơn vị
              <input
                className="field"
                name="unit"
                defaultValue="quả"
                required
                maxLength={30}
              />
            </label>
            <label>
              Ngày nhập
              <input className="field" name="receivedAt" type="date" required />
            </label>
            <label>
              Ngưỡng cảnh báo mẫu hỏng (%)
              <input
                className="field"
                name="threshold"
                type="number"
                min={0}
                max={100}
                defaultValue={20}
                required
              />
            </label>
            <label>
              Ghi chú
              <textarea className="field" name="notes" maxLength={4000} />
            </label>
            <button
              className="lab-button lab-button-primary self-end"
              disabled={busy}
            >
              {busy ? 'Đang lưu…' : 'Tạo lô'}
            </button>
          </form>
        </details>
        <label>
          Lọc loại quả
          <select
            className="field max-w-xs"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Tất cả</option>
            {Object.entries(FRUIT_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm">Hiển thị tối đa 100 lô gần nhất.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {items
            .filter((item) => !filter || item.fruitType === filter)
            .map((item) => (
              <Link
                key={item.id}
                href={`/batches/${item.id}`}
                className="lab-card lab-batch-link animate-fade-in-up p-5"
              >
                <span className="lab-stat-icon mb-4">
                  <LabIcon name="batch" />
                </span>
                <h2 className="font-bold">
                  {item.code} — {item.name}
                </h2>
                <p>
                  {FRUIT_LABELS[item.fruitType]} · {item._count.scans} mẫu ·{' '}
                  {item.status === 'OPEN' ? 'Đang kiểm tra' : 'Đã hoàn tất'}
                </p>
              </Link>
            ))}
        </div>
        {!items.length && <p>Chưa có lô hàng.</p>}
      </main>
    </>
  );
}
