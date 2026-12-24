import Link from 'next/link';

export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center brand-gradient rounded-xl text-white shadow-lg shadow-brand/30 ${className}`}
     >
      <svg viewBox="0 0 24 24" fill="none" className="h-[62%] w-[62%]" aria-hidden="true">
        <rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" />
        <path d="M5 11.5a7 7 0 0 0 14 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M12 18.5V22M8 22h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export default function Logo({ href = '/', compact = false, className = '' }: { href?: string; compact?: boolean; className?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 ${className}`} aria-label="BrandCast AI Studio home">
      <LogoMark />
      {!compact && (
        <span className="text-lg font-extrabold tracking-tight">
          Brand<span className="gradient-text">Cast</span>
        </span>
      )}
    </Link>
  );
}
