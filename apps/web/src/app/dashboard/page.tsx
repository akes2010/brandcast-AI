'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
type Org = { id: string; name: string; role: string };
const NAV: [string, string][] = [['Overview', '/dashboard'], ['Brands', '/dashboard/brands'], ['Projects', '/dashboard/projects'], ['Podcast Studio', '/dashboard/presenters'], ['Credits', '/dashboard/billing'], ['Social', '/dashboard/social']];
export default function Dashboard() {
  const r = useRouter(); const [me, setMe] = useState<any>(null); const [orgs, setOrgs] = useState<Org[]>([]); const [open, setOpen] = useState(false);
  useEffect(() => { (async () => { try { setMe(await api('/v1/auth/me')); setOrgs(await api('/v1/organisations')); } catch { r.push('/login'); } })(); }, [r]);
  if (!me) return <p className="p-6 text-muted">Loading…</p>;
  const toggle = () => { const d = document.documentElement.classList.toggle('dark'); try { localStorage.setItem('bc_theme', d ? 'dark' : 'light'); } catch {} };
  return (<div className="min-h-screen md:flex">
    <header className="flex items-center justify-between border-b border-line p-3 md:hidden">
      <button className="btn !px-3" aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}>Menu</button><strong>BrandCast</strong></header>
    <nav id="nav" className={`${open ? 'block' : 'hidden'} border-r border-line p-4 md:block md:w-60`} aria-label="Main">
      <ul className="space-y-1">{NAV.map(([n, href]) => <li key={n}><Link href={href} className="block rounded-lg px-3 py-3 hover:bg-surface">{n}</Link></li>)}</ul>
      <button className="mt-6 text-sm text-muted underline" onClick={toggle}>Toggle dark / light</button></nav>
    <section className="flex-1 p-5"><h1 className="text-2xl font-bold">Welcome, {me.name}</h1>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{orgs.map(o => <div key={o.id} className="card"><p className="font-semibold">{o.name}</p><p className="text-sm text-muted">{o.role}</p></div>)}</div>
      <p className="mt-6 text-sm text-muted">Start with a brand, add approved facts, then create a project to write and produce a script.</p></section></div>);
}
