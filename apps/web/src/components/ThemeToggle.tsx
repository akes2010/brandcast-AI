'use client';
import { useEffect, useState } from 'react';
import { Icon } from './icons';

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.classList.contains('dark')); }, []);
  function toggle() {
    const next = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', next);
    setDark(next);
    try { localStorage.setItem('bc_theme', next ? 'dark' : 'light'); } catch {}
  }
  return (
    <button type="button" onClick={toggle} className={`btn-ghost btn-icon ${className}`} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
      <span key={dark ? 'sun' : 'moon'} className="bc-pop inline-flex"><Icon name={dark ? 'sun' : 'moon'} /></span>
    </button>
  );
}
