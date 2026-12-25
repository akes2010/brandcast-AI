'use client';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import SkinPicker from './SkinPicker';
import { Icon, type IconName } from './icons';

const NAV: { label: string; href: string; icon: IconName }[] = [
  { label: 'Overview', href: '/dashboard', icon: 'home' },
  { label: 'Brands', href: '/dashboard/brands', icon: 'brand' },
  { label: 'Projects', href: '/dashboard/projects', icon: 'folder' },
  { label: 'Presenters', href: '/dashboard/presenters', icon: 'mic' },
  { label: 'Script studio', href: '/dashboard/script', icon: 'wand' },
  { label: 'Production', href: '/dashboard/production', icon: 'play' },
  { label: 'Clips', href: '/dashboard/clips', icon: 'film' },
  { label: 'Social', href: '/dashboard/social', icon: 'share' },
  { label: 'Credits', href: '/dashboard/billing', icon: 'coin' },
];

// One colour per nav item, so the sidebar stays colourful in every skin.
const NAV_COLORS = ['99 102 241', '236 72 153', '245 158 11', '16 185 129', '6 182 212', '59 130 246', '244 63 94', '168 85 247', '20 184 166', '217 70 239'];

type Me = { name: string; email: string; isSuperAdmin?: boolean };
type Org = { id: string; name: string; role: string };

export default function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [u, orgs] = await Promise.all([api<Me>('/v1/auth/me'), api<Org[]>('/v1/organisations')]);
        if (!live) return;
        setMe(u); setOrg(orgs[0] ?? null);
      } catch {
        if (live) { setFailed(true); router.replace('/login'); }
      }
    })();
    return () => { live = false; };
  }, [router]);

  useEffect(() => { setOpen(false); setMenu(false); }, [pathname]);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);

  async function logout() {
    try { await api('/v1/auth/logout', { method: 'POST', body: '{}' }); } catch {}
    router.replace('/login');
  }

  const initials = (me?.name ?? '?').split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
  const nav = me?.isSuperAdmin ? [...NAV, { label: 'AI setup', href: '/admin/ai', icon: 'sparkles' as IconName }, { label: 'AI providers', href: '/admin/providers', icon: 'shield' as IconName }] : NAV;
  const active = (href: string) => (href === '/dashboard' ? pathname === '/dashboard' : pathname === href || pathname.startsWith(href + '/'));

  const sidebar = (
    <div className="sidebar relative flex h-full flex-col">
      <div className="sidebar-blobs" aria-hidden="true">
        <span className="sidebar-blob sidebar-blob-1" />
        <span className="sidebar-blob sidebar-blob-2" />
        <span className="sidebar-blob sidebar-blob-3" />
      </div>

      <div className="relative z-10 flex h-full flex-col">
        <div className="flex items-center justify-between px-5 py-5">
          <Logo href="/dashboard" />
          <button type="button" className="btn-ghost btn-icon md:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><Icon name="close" /></button>
        </div>

        {org && (
          <div className="sidebar-card mx-4 mb-4 flex items-center gap-2.5 rounded-2xl border border-line/70 p-3">
            <span className="brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md shadow-brand/30">
              <Icon name="brand" className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{org.name}</span>
              <span className="block truncate text-xs text-muted">{org.role.toLowerCase()} workspace</span>
            </span>
          </div>
        )}

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-2" aria-label="Main">
          {nav.map((n, i) => {
            const on = active(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={on ? 'page' : undefined}
                className={`nav-link bc-slide-in ${on ? 'nav-link-active' : ''}`}
                style={{ animationDelay: `${i * 30}ms` }}>
                <span className="nav-ico" style={{ '--nc': NAV_COLORS[i % NAV_COLORS.length] } as CSSProperties}>
                  <Icon name={n.icon} className="h-[18px] w-[18px]" />
                </span>
                <span className="flex-1 truncate">{n.label}</span>
                {on && <span className="nav-dot" aria-hidden="true" />}
              </Link>
            );
          })}
        </nav>

        <div className="relative border-t border-line/70 p-4">
          {me && (
            <div className="relative">
              <button type="button" onClick={() => setMenu(v => !v)} aria-expanded={menu}
                className="sidebar-user flex w-full items-center gap-2.5 rounded-xl border border-line/60 p-2 text-left transition-colors hover:border-brand/40">
                <span className="brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-md shadow-brand/30">{initials}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{me.name}</span>
                  <span className="block truncate text-xs text-muted">{me.email}</span>
                </span>
                <Icon name="chevron-down" className={`h-4 w-4 text-muted transition-transform ${menu ? 'rotate-180' : ''}`} />
              </button>
              {menu && (
                <div className="bc-pop absolute bottom-full left-0 right-0 z-20 mb-2 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-xl">
                  {me.isSuperAdmin && (
                    <>
                      <Link href="/admin/ai" className="nav-link !py-2" onClick={() => setMenu(false)}><Icon name="sparkles" className="h-4 w-4" /> AI setup</Link>
                      <Link href="/admin/providers" className="nav-link !py-2" onClick={() => setMenu(false)}><Icon name="shield" className="h-4 w-4" /> AI providers</Link>
                    </>
                  )}
                  <button type="button" onClick={logout} className="nav-link w-full !py-2 text-left"><Icon name="logout" className="h-4 w-4" /> Sign out</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-bg">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-aurora opacity-70" aria-hidden="true" />

      {/* Desktop sidebar */}
      <aside className="sidebar fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line md:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/50 bc-fade-in" onClick={() => setOpen(false)} />
          <aside className="sidebar absolute inset-y-0 left-0 w-[86%] max-w-xs border-r border-line shadow-2xl bc-slide-in">{sidebar}</aside>
        </div>
      )}

      <div className="relative md:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line glass px-4 sm:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <button type="button" className="btn-ghost btn-icon" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}><Icon name="menu" /></button>
            <Logo href="/dashboard" compact />
          </div>
          <div className="hidden items-center gap-2 text-sm text-muted md:flex">
            <Icon name="sparkles" className="h-4 w-4 text-brand" />
            <span>Studio workspace</span>
          </div>
          <div className="flex items-center gap-1">
            <Link href="/" className="btn-ghost btn-sm hidden sm:inline-flex">Website</Link>
            <SkinPicker />
            <ThemeToggle />
            {me && (
              <span className="brand-gradient ml-1 flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white md:hidden">{initials}</span>
            )}
          </div>
        </header>
        <main className="relative mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {failed ? (
            <p className="text-sm text-muted">Taking you to the login page…</p>
          ) : !me ? (
            <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted" role="status">
              <span className="spinner-brand" />
              <p className="text-sm">Loading your studio…</p>
            </div>
          ) : children}
        </main>
      </div>
    </div>
  );
}
