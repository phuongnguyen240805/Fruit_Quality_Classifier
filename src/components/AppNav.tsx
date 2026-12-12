import Link from 'next/link';
import { useRouter } from 'next/router';

export default function AppNav() {
  const router = useRouter();
  return (
    <header className="border-b bg-white print:hidden">
      <nav
        aria-label="Điều hướng chính"
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-5 p-4"
      >
        <Link href="/batches" className="font-bold text-blue-800">
          AgriScan
        </Link>
        <Link href="/batches">Lô hàng</Link>
        <Link href="/">Quét mẫu</Link>
        <Link href="/history">Lịch sử AI</Link>
        <Link href="/dashboard">Thống kê xác nhận</Link>
        <button
          className="ml-auto"
          onClick={async () => {
            const response = await fetch('/api/auth/logout', {
              method: 'POST',
            });
            if (response.ok) await router.push('/login');
          }}
        >
          Đăng xuất
        </button>
      </nav>
    </header>
  );
}
