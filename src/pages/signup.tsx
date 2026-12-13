import Link from 'next/link';
import { useRouter } from 'next/router';
import type { FormEvent } from 'react';
import { useState } from 'react';

import AuthShell from '@/components/AuthShell';

export default function Signup() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('confirmPassword')) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.get('name'),
          email: form.get('email'),
          password: form.get('password'),
          confirmPassword: form.get('confirmPassword'),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await router.push('/batches');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể đăng ký tài khoản'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title="Tạo tài khoản AgriScan"
      description="Tạo tài khoản để quản lý lô hàng và lưu kết quả kiểm tra của bạn."
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          Họ và tên
          <input
            className="field"
            name="name"
            autoComplete="name"
            minLength={2}
            maxLength={100}
            required
            disabled={busy}
          />
        </label>
        <label className="block">
          Email
          <input
            className="field"
            name="email"
            type="email"
            autoComplete="username"
            maxLength={255}
            required
            disabled={busy}
          />
        </label>
        <label className="block">
          Mật khẩu
          <input
            className="field"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={12}
            maxLength={200}
            required
            disabled={busy}
            aria-describedby="password-hint"
          />
        </label>
        <p id="password-hint" className="lab-hint">
          Dùng từ 12 đến 200 ký tự cho mật khẩu.
        </p>
        <label className="block">
          Xác nhận mật khẩu
          <input
            className="field"
            name="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={12}
            maxLength={200}
            required
            disabled={busy}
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
          className="lab-button lab-button-primary w-full"
          disabled={busy}
        >
          {busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
        </button>
      </form>
      <p className="lab-hint text-center">
        Đã có tài khoản? <Link href="/login">Đăng nhập</Link>
      </p>
    </AuthShell>
  );
}
