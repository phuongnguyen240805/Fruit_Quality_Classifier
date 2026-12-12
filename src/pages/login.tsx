import { useRouter } from 'next/router';
import type { FormEvent } from 'react';
import { useState } from 'react';

import LabIcon from '@/components/LabIcon';

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.get('email'),
          password: form.get('password'),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await router.push('/batches');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="lab-login">
      <div className="lab-login-brand animate-fade-in-up">
        <span className="lab-brand-mark">
          <LabIcon name="flask" />
        </span>
        <strong>
          Fruits Quality <span>AI</span>
        </strong>
        <p>CNN Quality Assessment System</p>
      </div>
      <div className="lab-card lab-panel animate-fade-in-up">
        <span className="lab-eyebrow">INSPECTION WORKSPACE</span>
        <h1 className="my-2 text-xl font-bold">Đăng nhập AgriScan</h1>
        <p className="mb-6 text-xs text-slate-500">
          Truy cập lô hàng và kết quả kiểm tra của bạn.
        </p>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            Email
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              className="field"
            />
          </label>
          <label className="block">
            Mật khẩu
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={200}
              className="field"
            />
          </label>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <button
            disabled={busy}
            className="lab-button lab-button-primary w-full"
          >
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        </form>
        <p className="lab-hint text-center">
          Liên hệ quản trị để được cấp tài khoản.
        </p>
      </div>
    </main>
  );
}
