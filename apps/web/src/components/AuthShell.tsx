import type { ReactNode } from 'react';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import SkinPicker from './SkinPicker';
import { Icon, type IconName } from './icons';

const POINTS: [IconName, string, string][] = [
  ['wand', 'Script studio', 'Write on-brand conversations in seconds.'],
  ['film', 'Clips and exports', 'Turn one script into ready-to-post clips.'],
  ['share', 'Social publishing', 'Schedule posts or get a manual package.'],
];

export default function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-bg">
      <div className="pointer-events-none absolute inset-0 bg-aurora" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 bg-grid" aria-hidden="true" />

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6 sm:px-8">
        <header className="flex items-center justify-between">
          <Logo />
          <div className="flex items-center gap-1.5">
            <a href="/" className="btn-ghost hidden sm:inline-flex">Home</a>
            <SkinPicker />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center py-10">
          <div className="grid w-full items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
            <section className="hidden lg:block" aria-hidden="true">
              <span className="badge mb-5">AI-hosted video studio</span>
              <h2 className="text-4xl font-extrabold leading-[1.1] tracking-tight xl:text-5xl">
                Turn your brand <br /> into <span className="gradient-text">conversations.</span>
              </h2>
              <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
                Script, produce, cut, and publish AI-hosted podcasts and social clips from facts you approve.
              </p>

              <ul className="mt-8 space-y-3">
                {POINTS.map(([icon, title2, body], i) => (
                  <li key={title2} className={`card flex items-start gap-3.5 p-4 bc-fade-up bc-delay-${i + 1}`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand"><Icon name={icon} /></span>
                    <div>
                      <p className="text-sm font-semibold">{title2}</p>
                      <p className="text-sm text-muted">{body}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex items-center gap-4">
                <div className="flex items-end gap-1" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map(i => (
                    <span key={i} className="w-1.5 rounded-full bg-gradient-to-t from-brand to-brand2" style={{ height: 26, transformOrigin: 'bottom', animation: `bc-bar ${1 + i * 0.18}s ease-in-out ${i * 0.12}s infinite` }} />
                  ))}
                </div>
                <p className="text-sm text-muted"><strong className="text-fg">Ready in minutes.</strong> No camera, studio, or editing team needed.</p>
              </div>
            </section>

            <section className="mx-auto w-full max-w-md">
              <div className="card bc-pop p-6 sm:p-8">
                <div className="mb-6">
                  <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
                  <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
                </div>
                {children}
              </div>
              <p className="mt-4 text-center text-xs text-muted">By continuing you agree to use BrandCast responsibly and to label AI-generated media where required.</p>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
