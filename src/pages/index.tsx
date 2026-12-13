/* eslint-disable no-await-in-loop, no-restricted-syntax -- Sequential queue bounds AI memory usage. */
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';

import AppNav from '@/components/AppNav';
import LabIcon from '@/components/LabIcon';
import { FRUIT_LABELS } from '@/lib/domain';
import type { ModelCapabilities } from '@/lib/flaskClient';

interface Item {
  id: number;
  file: File;
  preview: string;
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
    fruitPredictions?: Record<string, number>;
    createdAt?: string;
    reviewRequired: boolean;
    reviewReasons?: string[];
    advice?: string;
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
  const [activeId, setActiveId] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const previews = useRef<string[]>([]);
  const sequence = useRef(0);
  const running = useRef(false);
  useEffect(
    () => () => previews.current.forEach((url) => URL.revokeObjectURL(url)),
    []
  );
  function addFiles(files: File[]) {
    if (running.current) return;
    if (
      files.some(
        (file) =>
          file.size > 10 * 1024 * 1024 ||
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      )
    ) {
      setError('Có ảnh không đúng định dạng hoặc vượt 10 MB');
      return;
    }
    setError('');
    const added = files.map((file) => {
      sequence.current += 1;
      const preview = URL.createObjectURL(file);
      previews.current.push(preview);
      return { id: sequence.current, file, preview, status: 'idle' };
    });
    setItems((previous) => [...previous, ...added]);
    if (activeId === null && added[0]) setActiveId(added[0].id);
  }
  function clearQueue() {
    if (running.current) return;
    previews.current.forEach((url) => URL.revokeObjectURL(url));
    previews.current = [];
    setItems([]);
    setActiveId(null);
  }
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
        setActiveId(item.id);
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
  const active = items.find((item) => item.id === activeId);
  const completed = items.filter((item) => item.status === 'completed').length;
  const result = active?.result;
  const supported =
    !!selected &&
    !!capabilities?.supported_fruits.includes(selected.fruitType) &&
    !!capabilities.quality_supported_fruits.includes(selected.fruitType);
  return (
    <>
      <AppNav />
      <main className="lab-workspace">
        <div className="lab-page-heading animate-fade-in-up">
          <div>
            <span className="lab-eyebrow">AI INSPECTION WORKSPACE</span>
            <h1>Quét mẫu trái cây</h1>
            <p>
              Chụp một loại trái cây chính trong mỗi ảnh. AI tự động phân loại;
              chỉ mẫu được cảnh báo mới cần xem lại.
            </p>
          </div>
          <span className="lab-tag">
            <LabIcon name="check" /> AI tự động · Có thể điều chỉnh
          </span>
        </div>
        {error && (
          <p role="alert" className="lab-error">
            {error}
          </p>
        )}
        <div className="lab-scanner-grid">
          <section className="lab-scanner-controls">
            <div className="lab-card lab-panel animate-fade-in-up">
              <h2 className="lab-panel-title">
                <LabIcon name="batch" /> Bối cảnh kiểm tra & lô hàng
              </h2>
              <label className="lab-label">
                Lô đang kiểm tra
                <select
                  className="field"
                  disabled={
                    busy || items.some((item) => item.status !== 'idle')
                  }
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
              {!batches.length && (
                <p className="lab-hint">
                  Tạo lô để lưu ảnh và xác nhận kết quả.{' '}
                  <Link href="/batches">Tạo lô hàng →</Link>
                </p>
              )}
              {capabilities && (
                <p className="lab-hint">
                  Loại mô hình đang hỗ trợ:{' '}
                  {capabilities.supported_fruits
                    .map((key) => FRUIT_LABELS[key])
                    .join(', ')}
                  .{' '}
                  {capabilities.review_required &&
                    'Mô hình đang chờ đánh giá xác nhận.'}
                </p>
              )}
              <div className="lab-context-tags">
                <span className="lab-tag">
                  {selected
                    ? FRUIT_LABELS[selected.fruitType]
                    : 'Chưa chọn loại của lô'}
                </span>
                <span className="lab-tag">JPEG · PNG · WEBP</span>
              </div>
              {selected && !supported && (
                <p role="alert">
                  Loại của lô chưa được mô hình hiện tại hỗ trợ. Xoài và thanh
                  long chỉ được bật sau khi triển khai mô hình mới.
                </p>
              )}
            </div>
            <div className="lab-card lab-panel animate-fade-in-up">
              <div className="lab-panel-heading">
                <h2 className="lab-panel-title">
                  <LabIcon name="scan" /> Khay nạp nông sản hàng loạt
                </h2>
                <span className="lab-tag">
                  {completed} / {items.length} mẫu
                </span>
              </div>
              <label
                className={`lab-upload ${dragging ? 'is-dragging' : ''} ${
                  busy ? 'is-disabled' : ''
                }`}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!busy) setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  addFiles(Array.from(event.dataTransfer.files));
                }}
              >
                <span className="lab-upload-icon">
                  <LabIcon name="upload" />
                </span>
                <strong>Chọn 1 hoặc nhiều ảnh nông sản</strong>
                <span>Chọn ảnh JPEG, PNG hoặc WEBP (tối đa 10 MB/ảnh)</span>
                <small>Kéo thả tệp hoặc nhấn để duyệt thư mục</small>
                <input
                  className="lab-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={busy}
                  onChange={(event) => {
                    const input = event.currentTarget;
                    addFiles(Array.from(input.files || []));
                    input.value = '';
                  }}
                />
              </label>
              <div className="lab-queue" aria-label="Hàng đợi ảnh">
                {!items.length && (
                  <div className="lab-queue-empty">
                    <LabIcon name="scan" />
                    <p>Chưa có mẫu nào được xếp hàng</p>
                    <small>Thêm ảnh để bắt đầu phân tích</small>
                  </div>
                )}
                {items.map((item) => (
                  <article
                    key={item.id}
                    className={`lab-queue-item ${
                      item.id === activeId ? 'is-selected' : ''
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={item.id === activeId}
                      onClick={() => setActiveId(item.id)}
                      aria-label={`Xem ảnh ${item.file.name}`}
                    >
                      <span className="lab-queue-thumbnail">
                        <img
                          src={item.preview}
                          alt={`Ảnh chờ ${item.file.name}`}
                        />
                        {item.status === 'processing' && (
                          <span className="lab-scan-line animate-scan-line" />
                        )}
                      </span>
                      <span className="lab-queue-name">
                        <strong>{item.file.name}</strong>
                        <small>{(item.file.size / 1024).toFixed(1)} KB</small>
                      </span>
                    </button>
                    <p className={`lab-queue-status ${item.status}`}>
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
                      <p role="alert" className="lab-error">
                        {item.error}
                      </p>
                    )}
                  </article>
                ))}
              </div>
              <div
                className="lab-queue-progress"
                role="progressbar"
                aria-label="Tiến độ phân tích"
                aria-valuemin={0}
                aria-valuemax={items.length || 1}
                aria-valuenow={completed}
              >
                <span
                  style={{
                    width: `${
                      items.length ? (completed / items.length) * 100 : 0
                    }%`,
                  }}
                />
              </div>
              <div className="lab-scanner-actions">
                <button
                  className="lab-button lab-button-primary"
                  disabled={
                    busy ||
                    !supported ||
                    !items.some((item) =>
                      ['idle', 'failed'].includes(item.status)
                    )
                  }
                  onClick={scan}
                >
                  {busy ? 'Đang phân tích…' : 'Phân tích / thử lại ảnh lỗi'}
                </button>
                <button
                  className="lab-button lab-button-secondary"
                  disabled={busy || !items.length}
                  onClick={clearQueue}
                >
                  Xóa hàng đợi
                </button>
              </div>
              {batchId && (
                <Link className="lab-review-link" href={`/batches/${batchId}`}>
                  Xem kết quả trong lô →
                </Link>
              )}
              <p className="lab-hint">
                Nếu thử lại thành công, mở lô để xóa bản ghi lỗi trước đó trước
                khi chốt lô.
              </p>
            </div>
          </section>
          <section
            className="lab-scanner-diagnostics"
            aria-label="Phân tích ảnh được chọn"
          >
            {active ? (
              <>
                <div
                  className="lab-card lab-panel animate-fade-in-up"
                  key={active.id}
                >
                  <div className="lab-panel-heading">
                    <h2 className="lab-panel-title">
                      <LabIcon name="eye" /> Khung soi song song (Dual-view
                      microscope)
                    </h2>
                    <span className="lab-tag">
                      {result?.createdAt
                        ? `Scan-Time: ${new Date(
                            result.createdAt
                          ).toLocaleString('vi-VN')}`
                        : `Mẫu ${items.indexOf(active) + 1}`}
                    </span>
                  </div>
                  <div className="lab-dual-view">
                    <figure>
                      <figcaption>Mẫu gốc (Original optical view)</figcaption>
                      <div className="lab-optical-view">
                        <img
                          src={result?.originalImage || active.preview}
                          alt="Ảnh mẫu đang chọn"
                        />
                        <span className="lab-focal-hud" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                          <i />
                          <b>+</b>
                        </span>
                        {active.status === 'processing' && (
                          <span className="lab-scan-line animate-scan-line" />
                        )}
                      </div>
                    </figure>
                    <figure>
                      <figcaption>
                        Bản đồ nhiệt tích chập (CNN Grad-CAM)
                      </figcaption>
                      <div className="lab-optical-view">
                        {result ? (
                          <>
                            <img
                              src={result.heatmapImage}
                              alt={`Grad-CAM cho dự đoán ${result.qualityStatus}`}
                            />
                            <span className="lab-attention-label">
                              XAI Attention Region
                            </span>
                          </>
                        ) : (
                          <div className="lab-heatmap-wait">
                            <span
                              className={
                                active.status === 'processing'
                                  ? 'lab-wait-ring animate-spin-slow'
                                  : 'lab-wait-ring'
                              }
                            >
                              <LabIcon name="flask" />
                            </span>
                            <strong>
                              {active.status === 'processing'
                                ? 'Đang phân tích ảnh…'
                                : 'Chờ phân tích mô hình'}
                            </strong>
                            <small>
                              Bản đồ nhiệt sẽ hiển thị sau khi xử lý
                            </small>
                          </div>
                        )}
                      </div>
                    </figure>
                  </div>
                  {result && (
                    <p className="lab-hint">
                      Grad-CAM cho kết quả chất lượng{' '}
                      {result.qualityStatus === 'fresh' ? 'tươi' : 'hỏng'}: xanh
                      = đóng góp thấp, đỏ = đóng góp cao. Vùng nóng không phải
                      vùng bệnh đã được xác định.
                    </p>
                  )}
                </div>
                {result && (
                  <div className="lab-card lab-panel animate-fade-in-up">
                    <h2 className="lab-panel-title">
                      <LabIcon name="chart" /> Báo cáo kiểm định AI
                    </h2>
                    <div className="lab-insights-grid">
                      <div
                        className={`lab-quality-summary ${result.qualityStatus}`}
                      >
                        <span className="lab-eyebrow">
                          Điểm đầu ra chất lượng
                        </span>
                        <div
                          className="lab-quality-ring"
                          style={{
                            background: `conic-gradient(${
                              result.qualityStatus === 'fresh'
                                ? '#10b981'
                                : '#ef4444'
                            } ${result.qualityConfidence}%, #e2e8f0 0)`,
                          }}
                        >
                          <span>
                            <strong>
                              {result.qualityConfidence.toFixed(1)}%
                            </strong>
                            <small>Điểm mô hình</small>
                          </span>
                        </div>
                        <strong className="lab-quality-badge">
                          {result.qualityStatus === 'fresh' ? 'Tươi' : 'Hỏng'}
                          {' · '}
                          {result.reviewRequired ? 'Cần xem lại' : 'AI tự động'}
                        </strong>
                      </div>
                      <div className="lab-classification">
                        <span className="lab-eyebrow">
                          Loại quả được dự đoán
                        </span>
                        <h3>
                          {FRUIT_LABELS[result.fruitType]}{' '}
                          <small>{result.fruitConfidence.toFixed(1)}%</small>
                        </h3>
                        <p className="lab-hint">
                          Ảnh được xếp vào một nhãn:{' '}
                          <strong>{FRUIT_LABELS[result.fruitType]}</strong>.
                          Điểm các nhãn còn lại là mức so sánh của mô hình,
                          không có nghĩa ảnh chứa những loại quả đó.
                        </p>
                        <details className="lab-score-details">
                          <summary>Xem điểm so sánh giữa các nhãn</summary>
                          <div className="lab-classification-bars">
                            {Object.entries(
                              result.fruitPredictions || {
                                [result.fruitType]: result.fruitConfidence,
                              }
                            )
                              .sort((a, b) => b[1] - a[1])
                              .map(([fruit, score]) => (
                                <div key={fruit}>
                                  <span>{FRUIT_LABELS[fruit] || fruit}</span>
                                  <div>
                                    <span style={{ width: `${score}%` }} />
                                  </div>
                                  <strong>{score.toFixed(1)}%</strong>
                                </div>
                              ))}
                          </div>
                        </details>
                      </div>
                    </div>
                    <p className="lab-hint">
                      Điểm mô hình chưa được hiệu chuẩn thành xác suất đúng.
                      Grad-CAM chỉ minh họa vùng ảnh ảnh hưởng đến đầu ra.
                    </p>
                  </div>
                )}
                {result?.advice && (
                  <div className="lab-card lab-panel animate-fade-in-up">
                    <h2 className="lab-panel-title">
                      <LabIcon name="flask" /> Khuyến nghị xử lý
                    </h2>
                    <p className="whitespace-pre-wrap">{result.advice}</p>
                  </div>
                )}
                <div className="lab-review-notice">
                  <LabIcon name="check" />
                  <div>
                    <h3>
                      {result?.reviewRequired
                        ? 'Mẫu cần xem lại'
                        : 'Kết quả AI được lưu vào lô'}
                    </h3>
                    <p>
                      Mẫu đúng loại lô, điểm loại từ 90% và chất lượng từ 80%
                      được dùng tự động. Mẫu điểm thấp hoặc lệch loại cần xem
                      lại. Bạn luôn có thể điều chỉnh trong phiếu lô.
                    </p>
                    {batchId && (
                      <Link href={`/batches/${batchId}`}>
                        Mở phiếu kiểm tra →
                      </Link>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="lab-card lab-scanner-empty animate-fade-in-up">
                <div className="lab-idle-orbit">
                  <span className="animate-pulse-ring" />
                  <span className="animate-grid-pulse" />
                  <LabIcon name="flask" />
                </div>
                <h2>Trạm phân tích chất lượng AI</h2>
                <p>
                  Xếp ảnh vào khay để mở khung soi song song và xem kết quả phân
                  tích.
                </p>
                <span className="lab-tag">Ảnh gốc · Grad-CAM · Xác nhận</span>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
