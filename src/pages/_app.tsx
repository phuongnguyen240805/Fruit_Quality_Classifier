import '../styles/global.css';

import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

import type { AIStatus } from '@/components/AIStatus';
import { AIStatusContext } from '@/components/AIStatus';

const PUBLIC_ROUTES = ['/login', '/signup'];

export default function MyApp({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const [verifiedPath, setVerifiedPath] = useState('');
  const ready =
    PUBLIC_ROUTES.includes(router.pathname) || verifiedPath === router.pathname;
  const [aiStatus, setAIStatus] = useState<AIStatus>('checking');
  useEffect(() => {
    if (!ready || PUBLIC_ROUTES.includes(router.pathname)) return undefined;
    let current = true;
    const check = async () => {
      try {
        const response = await fetch('/api/health');
        const data = await response.json();
        if (current)
          setAIStatus(
            response.ok && data.status === 'ok' ? 'online' : 'offline'
          );
      } catch {
        if (current) setAIStatus('offline');
      }
    };
    check();
    const timer = setInterval(check, 20000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [ready, router.pathname]);
  useEffect(() => {
    let current = true;
    if (PUBLIC_ROUTES.includes(router.pathname)) {
      return () => {
        current = false;
      };
    }
    fetch('/api/auth/me')
      .then(async (response) => {
        if (!current) return;
        if (response.ok) setVerifiedPath(router.pathname);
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
    <AIStatusContext.Provider value={aiStatus}>
      <Component {...pageProps} />
    </AIStatusContext.Provider>
  ) : (
    <p className="p-6">Đang kiểm tra phiên đăng nhập…</p>
  );
}
