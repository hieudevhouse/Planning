'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { appGroupsRead, goalsRead, remindersRead } from '@/lib/api';
import Brand from './Brand';
import NotificationBell from './NotificationBell';

const links = [
  { href: '/day', label: 'Hôm nay', icon: 'fa-sun' },
  { href: '/goals', label: 'Mục tiêu', icon: 'fa-bullseye' },
  { href: '/calendar', label: 'Lịch', icon: 'fa-calendar' },
  { href: '/apps', label: 'Ứng dụng', icon: 'fa-grip' },
  { href: '/spend', label: 'Chi tiêu', icon: 'fa-wallet' },
];

function NavigationPending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-pending" role="status" aria-label="Đang chuyển trang" /> : null;
}

export default function Header() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const name = user?.name || user?.email || 'Tài khoản';

  function preload(href: string) {
    if (!user || href === pathname) return;
    if (href === '/goals') void goalsRead.get().catch(() => undefined);
    if (href === '/apps') void appGroupsRead.get().catch(() => undefined);
  }

  return (
    <header className="app-nav">
      <div className="bar-inner">
        <div className="app-brand-tools">
          <Brand href="/calendar" />
          {user && <NotificationBell key={user.id} />}
        </div>
        <nav className="nav" aria-label="Điều hướng chính">
          {links.map(({ href, label, icon }) => (
            <Link key={href} href={href} className="nav-link" aria-label={label} aria-current={pathname === href ? 'page' : undefined}
              onPointerEnter={event => { if (event.pointerType === 'mouse') preload(href); }}
              onFocus={() => preload(href)} onNavigate={() => preload(href)}>
              <i className={'fa-solid ' + icon} aria-hidden="true" />
              <span>{label}</span>
              <NavigationPending />
            </Link>
          ))}
        </nav>
        {user ? (
          <details className="account">
            <summary aria-label="Menu tài khoản">
              <span className="avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
              <span className="account-name">{name}</span>
              <i className="fa-solid fa-angle-down account-chevron" aria-hidden="true" />
            </summary>
            <div className="account-menu">
              <Link href="/profile" onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}>Hồ sơ</Link>
              <button className="danger" onClick={() => {
                goalsRead.invalidate();
                appGroupsRead.invalidate();
                remindersRead.invalidate();
                logout();
                router.replace('/login');
              }}>Đăng xuất</button>
            </div>
          </details>
        ) : <Link className="action quiet" href="/login">Đăng nhập</Link>}
      </div>
    </header>
  );
}
