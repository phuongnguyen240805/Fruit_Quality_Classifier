import Link from 'next/link';
import { useRouter } from 'next/router';
import type { FormEvent } from 'react';
import { useState } from 'react';

import AuthShell from '@/components/AuthShell';

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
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
    <AuthShell
      title="Đăng nhập AgriScan"
      description="Truy cập lô hàng và kết quả kiểm tra của bạn."
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          Email
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={255}
            disabled={busy}
            className="field"
          />
        </label>
        <label className="block">
          Mật khẩu
          <input
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            disabled={busy}
            maxLength={200}
            className="field"
          />
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(event) => setShowPassword(event.target.checked)}
          />
          Hiện mật khẩu
        </label>
        {error && (
          <p role="alert" className="lab-error">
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
        Chưa có tài khoản? <Link href="/signup">Tạo tài khoản</Link>
      </p>
    </AuthShell>
  );
}
