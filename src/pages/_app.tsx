import '../styles/global.css';

import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

export default function MyApp({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    if (router.pathname === '/login') {
      setReady(true);
      return () => {
        current = false;
      };
    }
    setReady(false);
    fetch('/api/auth/me')
      .then(async (response) => {
        if (!current) return;
        if (response.ok) setReady(true);
        else await router.replace('/login');
      })
      .catch(() => {
        if (current) router.replace('/login');
      });
    return () => {
      current = false;
    };
  }, [router.pathname]);
  return ready ? (
    <Component {...pageProps} />
  ) : (
    <p className="p-6">Đang kiểm tra phiên đăng nhập…</p>
  );
}
