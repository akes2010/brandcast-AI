import type { ReactNode } from 'react';
import Link from 'next/link';
import { Icon, type IconName } from './icons';

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'ok' | 'info'; children: ReactNode }) {
  const cls = kind === 'error' ? 'alert-error' : kind === 'ok' ? 'alert-ok' : 'alert-info';
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`alert ${cls} bc-fade-in`}>
      <Icon name={kind === 'error' ? 'alert' : kind === 'ok' ? 'check' : 'info'} className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

export function PageHeader({ title, subtitle, icon, actions }: { title: string; subtitle?: string; icon?: IconName; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-3.5">
        {icon && (
          <span className="brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg shadow-brand/25">
            <Icon name={icon} />
          </span>
        )}
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon = 'sparkles', title, body, action }: { icon?: IconName; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-2 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/10 text-brand"><Icon name={icon} /></span>
      <p className="font-semibold">{title}</p>
      {body && <p className="max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted bc-fade-in" role="status">
      <span className="spinner-brand" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="skeleton h-20 w-full" />)}
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-brand">
      <Icon name="arrow-left" className="h-4 w-4" /> {children}
    </Link>
  );
}

export function StatusBadge({ state }: { state: string }) {
  const s = state.toUpperCase();
  const cls = /SUCCEEDED|APPROVED|ACTIVE|VERIFIED|COMPLETE|OK/.test(s) ? 'badge badge-ok'
    : /FAILED|ERROR|REJECTED|REVOKED/.test(s) ? 'badge badge-danger'
    : /RUNNING|PROCESSING|PENDING|QUEUED|PROPOSED/.test(s) ? 'badge badge-warn'
    : 'badge badge-muted';
  return <span className={cls}>{state.toLowerCase().replace(/_/g, ' ')}</span>;
}
