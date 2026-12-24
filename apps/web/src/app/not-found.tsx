import Link from 'next/link';
import Logo from '@/components/Logo';
import { Icon } from '@/components/icons';

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-bg px-5 text-center">
      <div className="pointer-events-none absolute inset-0 bg-aurora" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 bg-grid" aria-hidden="true" />
      <div className="relative bc-page">
        <Logo className="mb-10" />
        <p className="text-7xl font-extrabold tracking-tight gradient-text">404</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">This page is not here</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted">The link may be old, or the page may have moved. Head back to the studio.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn-secondary">Go home</Link>
          <Link href="/dashboard" className="btn">Open studio <Icon name="arrow-right" className="h-4 w-4" /></Link>
        </div>
      </div>
    </div>
  );
}
