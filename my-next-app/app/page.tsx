import Image from 'next/image';
import Link from 'next/link';
import Brand from '@/components/layout/Brand';

const features = [
  { href: '/day', icon: 'fa-sun', title: 'Không gian hôm nay', summary: 'Làm việc hôm nay và lên kế hoạch cho ngày mai.' },
  { href: '/goals', icon: 'fa-bullseye', title: 'Mục tiêu', summary: 'Theo dõi tiến độ theo tháng và năm.' },
  { href: '/calendar', icon: 'fa-calendar', title: 'Lịch công việc', summary: 'Sắp xếp công việc theo ngày và khung giờ.' },
  { href: '/spend', icon: 'fa-wallet', title: 'Chi tiêu', summary: 'Theo dõi các khoản chi theo ngày, tháng và năm.' },
  { href: '/apps', icon: 'fa-grip', title: 'Ứng dụng', summary: 'Gom các liên kết thường dùng theo nhóm.' },
];

export default function Home() {
  return (
    <>
      <header className="topbar">
        <div className="bar-inner">
          <Brand />
        </div>
      </header>
      <main className="workspace landing">
        <section className="hero" aria-labelledby="landing-title">
          <div className="hero-copy">
            <h1 id="landing-title">Lên kế hoạch.<br /><span className="hero-accent">Tiến từng bước.</span></h1>
            <p>Sắp xếp công việc, theo dõi mục tiêu và quản lý chi tiêu trong một không gian cá nhân.</p>
            <Link className="action primary" href="/login">Đăng nhập với Google</Link>
          </div>
          <div className="hero-visual">
            <Image src="/planning-studio.webp" alt="" fill priority unoptimized />
          </div>
        </section>
        <nav className="hero-links" aria-label="Khám phá Planning">
          {features.map(({ href, icon, title, summary }) => (
            <Link className="hero-link" key={href} href={href}>
              <span className="hero-link-icon"><i className={'fa-solid ' + icon} aria-hidden="true" /></span>
              <span><strong>{title}</strong><small>{summary}</small></span>
            </Link>
          ))}
        </nav>
      </main>
    </>
  );
}
