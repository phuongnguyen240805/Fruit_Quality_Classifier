import Link from 'next/link';
import { useRouter } from 'next/router';
import { useContext } from 'react';

import { AIStatusContext } from './AIStatus';
import LabIcon from './LabIcon';

const links = [
  { href: '/', label: 'Máy Quét AI', icon: 'scan' },
  { href: '/batches', label: 'Lô hàng', icon: 'batch' },
  { href: '/history', label: 'Lịch Sử Quét', icon: 'history' },
  { href: '/dashboard', label: 'Dashboard', icon: 'chart' },
] as const;

export default function AppNav() {
  const router = useRouter();
  const status = useContext(AIStatusContext);
  return (
    <header className="lab-nav print:hidden">
      <div className="lab-nav-inner">
        <Link
          href="/"
          className="lab-brand"
          aria-label="Fruit Quality AI — Máy quét"
        >
          <span className="lab-brand-mark">
            <LabIcon name="flask" />
          </span>
          <span>
            <strong>
              Fruits Quality <span>AI</span>
            </strong>
            <small>CNN Quality Assessment System</small>
          </span>
        </Link>
        <nav aria-label="Điều hướng chính" className="lab-nav-links">
          {links.map((link) => {
            const active =
              link.href === '/'
                ? router.pathname === '/'
                : router.pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={active ? 'is-active' : ''}
              >
                <LabIcon name={link.icon} />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="lab-nav-actions">
          <span className="lab-connection" role="status">
            <span className={`lab-status-dot ${status}`} />
            {
              {
                online: 'Flask AI · Online',
                offline: 'Flask AI · Offline',
                checking: 'Đang kết nối…',
              }[status]
            }
          </span>
          <button
            className="lab-logout"
            title="Đăng xuất"
            onClick={async () => {
              const response = await fetch('/api/auth/logout', {
                method: 'POST',
              });
              if (response.ok || response.status === 401)
                await router.push('/login');
            }}
          >
            <LabIcon name="logout" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    </header>
  );
}
