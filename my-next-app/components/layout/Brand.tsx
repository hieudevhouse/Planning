import Image from 'next/image';
import Link from 'next/link';

export default function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="brand">
      <Image className="brand-mark" src="/planning-mark.png?v=calendar-mint" width={40} height={40} alt="" unoptimized />
      <span>Planning</span>
    </Link>
  );
}
