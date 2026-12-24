'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Icon, type IconName } from '@/components/icons';

type Stats = { wallet: any; brands: any[]; projects: any[]; presenters: any[]; ready: any };

const QUICK: [string, string, string, IconName][] = [
  ['Add a brand', 'Save the facts your content can use.', '/dashboard/brands', 'brand'],
  ['Start a project', 'Set the goal, audience, and market.', '/dashboard/projects', 'folder'],
  ['Write a script', 'Generate an on-brand conversation.', '/dashboard/script', 'wand'],
  ['Get credits', 'Buy a pack and start producing.', '/dashboard/billing', 'coin'],
];

export default function Dashboard() {
  const org = useOrg();
  const [name, setName] = useState('');
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!org) return;
    let live = true;
    (async () => {
      try {
        const [me, wallet, brands, projects, presenters] = await Promise.all([
          api<any>('/v1/auth/me'),
          api<any>('/v1/billing/wallet', { orgId: org.id }).catch(() => null),
          api<any[]>('/v1/brands', { orgId: org.id }).catch(() => []),
          api<any[]>('/v1/projects', { orgId: org.id }).catch(() => []),
          api<any[]>('/v1/presenters', { orgId: org.id }).catch(() => []),
        ]);
        if (!live) return;
        setName(me.name);
        const ready = brands[0] ? await api<any>(`/v1/brands/${brands[0].id}/readiness`, { orgId: org.id }).catch(() => null) : null;
        if (live) setStats({ wallet, brands, projects, presenters, ready });
      } catch (e: any) { if (live) setErr(e.message); }
    })();
    return () => { live = false; };
  }, [org]);

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;

  const steps = [
    { label: 'Create a brand', done: (stats?.brands.length ?? 0) > 0, hint: 'Add your company or product.', href: '/dashboard/brands' },
    { label: 'Add approved facts', done: !!stats?.ready?.ready, hint: 'These facts keep your scripts honest.', href: stats?.brands[0] ? `/dashboard/brands/detail?id=${stats.brands[0].id}` : '/dashboard/brands' },
    { label: 'Create a project', done: (stats?.projects.length ?? 0) > 0, hint: 'Set goal, audience, and market.', href: '/dashboard/projects' },
    { label: 'Add a presenter', done: (stats?.presenters.length ?? 0) > 0, hint: 'Save voice and style for reuse.', href: '/dashboard/presenters' },
  ];
  const doneCount = steps.filter(s => s.done).length;
  const pct = Math.round((doneCount / steps.length) * 100);
  const cards: { label: string; value: string | number; sub: string; icon: IconName; href: string }[] = [
    { label: 'Credits available', value: stats?.wallet?.available ?? '—', sub: stats?.wallet?.reserved ? `${stats.wallet.reserved} held for jobs` : 'Ready to spend', icon: 'coin', href: '/dashboard/billing' },
    { label: 'Brands', value: stats?.brands.length ?? '—', sub: 'Knowledge profiles', icon: 'brand', href: '/dashboard/brands' },
    { label: 'Projects', value: stats?.projects.length ?? '—', sub: 'Content campaigns', icon: 'folder', href: '/dashboard/projects' },
    { label: 'Presenters', value: stats?.presenters.length ?? '—', sub: 'Host profiles', icon: 'mic', href: '/dashboard/presenters' },
  ];

  return (
    <div className="bc-page space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-line bg-surface p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-aurora" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-brand/20 blur-3xl bc-float" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <span className="badge mb-3"><Icon name="sparkles" className="h-3 w-3" /> Studio overview</span>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Welcome back{name ? `, ${name.split(' ')[0]}` : ''}.</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
              Start with a brand, add approved facts, then create a project and write your first script.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/brands" className="btn-secondary"><Icon name="brand" className="h-4 w-4" /> Add brand</Link>
            <Link href="/dashboard/projects" className="btn">New project <Icon name="arrow-right" className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      {err && <p role="alert" className="alert alert-error">{err}</p>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Workspace stats">
        {cards.map((c, i) => (
          <Link key={c.label} href={c.href} className={`card card-hover bc-fade-up bc-delay-${i + 1} block`}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">{c.label}</p>
                <p className="mt-1.5 text-3xl font-extrabold tracking-tight">{stats ? c.value : <span className="inline-block h-8 w-12 animate-pulse rounded-lg bg-surface2 align-middle" />}</p>
                <p className="mt-1 text-xs text-muted">{c.sub}</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand"><Icon name={c.icon} /></span>
            </div>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <section className="card h-fit">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Get set up</h2>
              <p className="text-sm text-muted">{doneCount} of {steps.length} steps done</p>
            </div>
            <span className="text-2xl font-extrabold gradient-text">{pct}%</span>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Setup progress">
            <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${pct}%`, backgroundImage: 'linear-gradient(90deg, rgb(var(--brand)), rgb(var(--brand2)))' }} />
          </div>
          <ul className="mt-5 space-y-2">
            {steps.map(s => (
              <li key={s.label}>
                <Link href={s.href} className="group flex items-center gap-3 rounded-xl border border-line p-3 transition-all hover:border-brand/40 hover:bg-surface2">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${s.done ? 'border-ok/40 bg-ok/15 text-ok' : 'border-line text-muted'}`}>
                    {s.done ? <Icon name="check" className="h-4 w-4" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-medium ${s.done ? 'text-muted line-through decoration-muted/50' : ''}`}>{s.label}</span>
                    <span className="block text-xs text-muted">{s.hint}</span>
                  </span>
                  <Icon name="arrow-right" className="h-4 w-4 text-muted transition-transform group-hover:translate-x-1 group-hover:text-brand" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-6">
          <div className="card">
            <h2 className="font-semibold">Quick actions</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {QUICK.map(([title, body, href, icon], i) => (
                <Link key={href} href={href} className={`group rounded-2xl border border-line bg-surface2/50 p-4 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:bg-surface bc-fade-up bc-delay-${i + 1}`}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand"><Icon name={icon} className="h-[18px] w-[18px]" /></span>
                  <p className="mt-3 text-sm font-semibold group-hover:text-brand">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{body}</p>
                </Link>
              ))}
            </div>
          </div>
          {stats && stats.projects.length > 0 && (
            <div className="card">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Recent projects</h2>
                <Link href="/dashboard/projects" className="link text-sm">View all</Link>
              </div>
              <ul className="mt-3 space-y-1.5">
                {stats.projects.slice(0, 3).map(p => (
                  <li key={p.id}>
                    <Link href={`/dashboard/script?project=${p.id}&lang=${p.language}`} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors hover:bg-surface2">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="block truncate text-xs text-muted">{p.objective} · {p.market}</span>
                      </span>
                      <Icon name="arrow-right" className="h-4 w-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
