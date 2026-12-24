import Link from 'next/link';
import type { ReactNode } from 'react';

function Icon({ children, className = 'h-5 w-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}

function Logo() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand" aria-label="BrandCast home">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-lg shadow-indigo-500/25">
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
          <path d="M8.5 7.5v9l7.5-4.5-7.5-4.5Z" fill="currentColor" />
          <path d="M5 4.5a10 10 0 0 1 14 0M7.5 7a6.4 6.4 0 0 1 9 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </span>
      <span className="text-lg font-extrabold tracking-tight">BrandCast</span>
    </Link>
  );
}

const NAV_LINKS = [
  ['Features', '#features'],
  ['How it works', '#how-it-works'],
  ['Studio', '#studio'],
  ['FAQ', '#faq'],
] as const;

const FEATURES = [
  {
    title: 'Brand knowledge base',
    desc: 'Add approved facts, prices, and disclaimers. Every script stays grounded in what you approve.',
    tint: 'from-indigo-500/15 to-blue-500/15 text-indigo-600 dark:text-indigo-300',
    icon: (
      <>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
        <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20" />
      </>
    ),
  },
  {
    title: 'Script studio',
    desc: 'Brief the studio, get a structured script, rewrite any line, and save versions until it sounds right.',
    tint: 'from-violet-500/15 to-purple-500/15 text-violet-600 dark:text-violet-300',
    icon: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </>
    ),
  },
  {
    title: 'AI presenters',
    desc: 'Keep one consistent host for your show and pick the look and voice that fit your brand.',
    tint: 'from-fuchsia-500/15 to-pink-500/15 text-fuchsia-600 dark:text-fuchsia-300',
    icon: (
      <>
        <rect x="9" y="2" width="6" height="11" rx="3" />
        <path d="M5 10a7 7 0 0 0 14 0" />
        <path d="M12 17v4M8 21h8" />
      </>
    ),
  },
  {
    title: 'Clips that travel',
    desc: 'Turn approved scripts into short vertical clips with captions, brand colours, logos, and thumbnails.',
    tint: 'from-cyan-500/15 to-sky-500/15 text-cyan-600 dark:text-cyan-300',
    icon: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
      </>
    ),
  },
  {
    title: 'Publish and export',
    desc: 'Publish to YouTube when connected, or download a ready-to-post package for every other platform.',
    tint: 'from-emerald-500/15 to-teal-500/15 text-emerald-600 dark:text-emerald-300',
    icon: (
      <>
        <path d="M22 2 11 13" />
        <path d="M22 2 15 22l-4-9-9-4Z" />
      </>
    ),
  },
  {
    title: 'Credits you can see',
    desc: 'Get a clear cost estimate before every production, then follow each credit in your billing ledger.',
    tint: 'from-amber-500/15 to-orange-500/15 text-amber-600 dark:text-amber-300',
    icon: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20M6 15h4" />
      </>
    ),
  },
];

const STEPS = [
  {
    n: '01',
    title: 'Set up your brand',
    desc: 'Add your brand name, colours, logo, and approved facts. Upload documents and let the studio extract the facts you confirm.',
  },
  {
    n: '02',
    title: 'Write and approve',
    desc: 'Choose a topic and length. Edit the script line by line, save versions, and approve the one you trust.',
  },
  {
    n: '03',
    title: 'Produce the episode',
    desc: 'Pick a presenter, preset, and quality. See the credit estimate, confirm, and let the render run in the background.',
  },
  {
    n: '04',
    title: 'Clip and publish',
    desc: 'Get vertical clips with captions and thumbnails. Publish to connected platforms or export a manual package.',
  },
];

const FAQS = [
  {
    q: 'What does BrandCast make?',
    a: 'BrandCast turns approved brand facts into a scripted video podcast and short social clips. It covers the full path: brand setup, script writing, approval, video rendering, downloads, and publishing.',
  },
  {
    q: 'Does a script need approval before production?',
    a: 'Yes. Production starts only from an approved script version. You can rewrite lines and keep earlier versions until the script is ready.',
  },
  {
    q: 'Where can I publish?',
    a: 'YouTube direct publishing works when you connect your Google account. Other platforms use a manual package with the video, captions, and post details ready to upload.',
  },
  {
    q: 'How do credits work?',
    a: 'You buy credit packs and see an estimate before a production job. Credits are reserved for the job and settled when it finishes. The credits and billing page shows your balance and ledger.',
  },
  {
    q: 'Can I use my own AI provider?',
    a: 'Yes. An administrator can add a provider, its key or endpoint, and models. The built-in generic-http adapter works with any provider or gateway that follows the HTTP contract in the provider guide.',
  },
  {
    q: 'Does it work on a phone?',
    a: 'Yes. The studio is built for small screens and slow connections. Script writing and approvals run in your browser, and video rendering runs on the server.',
  },
];

const PIPELINE = [
  { label: 'Script', state: 'done' },
  { label: 'Voice', state: 'done' },
  { label: 'Video', state: 'active' },
  { label: 'Clips', state: 'next' },
] as const;

const cta =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const ctaGhost =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-line bg-surface/80 px-6 py-3 text-sm font-semibold text-fg backdrop-blur transition hover:border-brand/50 hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const linkFocus =
  'rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand';

export default function Home() {
  return (
    <div className="overflow-x-hidden">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm font-medium text-muted md:flex" aria-label="Main">
            {NAV_LINKS.map(([label, href]) => (
              <a key={href} href={href} className={`transition hover:text-fg ${linkFocus}`}>{label}</a>
            ))}
          </nav>
          <div className="hidden items-center gap-2 sm:flex">
            <Link href="/login" className={`px-3 py-2 text-sm font-semibold text-fg transition hover:text-brand ${linkFocus}`}>Log in</Link>
            <Link href="/register" className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              Get started
            </Link>
          </div>
          <details className="relative md:hidden">
            <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg border border-line bg-surface text-fg [&::-webkit-details-marker]:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" aria-label="Open menu">
              <Icon className="h-5 w-5"><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
            </summary>
            <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-line bg-surface p-3 shadow-2xl shadow-black/10">
              <nav className="grid gap-1 text-sm font-medium" aria-label="Mobile">
                {NAV_LINKS.map(([label, href]) => (
                  <a key={href} href={href} className={`rounded-lg px-3 py-3 transition hover:bg-bg ${linkFocus}`}>{label}</a>
                ))}
                <div className="my-2 border-t border-line" />
                <Link href="/login" className={`rounded-lg px-3 py-3 transition hover:bg-bg ${linkFocus}`}>Log in</Link>
                <Link href="/register" className="mt-1 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 font-semibold text-white">
                  Get started
                </Link>
              </nav>
            </div>
          </details>
        </div>
      </header>

      {/* Hero */}
      <section className="relative isolate" aria-labelledby="hero-title">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-r from-indigo-500/25 via-violet-500/20 to-fuchsia-500/25 blur-3xl" />
          <div className="absolute -left-24 top-64 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
          <div className="absolute -right-20 top-24 h-72 w-72 rounded-full bg-fuchsia-500/15 blur-3xl" />
          <div
            className="absolute inset-0 opacity-70"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgb(var(--line) / 0.35) 1px, transparent 1px), linear-gradient(to bottom, rgb(var(--line) / 0.35) 1px, transparent 1px)',
              backgroundSize: '56px 56px',
              maskImage: 'radial-gradient(ellipse 75% 65% at 50% 0%, black 45%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(ellipse 75% 65% at 50% 0%, black 45%, transparent 100%)',
            }}
          />
        </div>

        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-16 sm:px-8 sm:pb-24 sm:pt-20 lg:grid-cols-[1.02fr_1fr] lg:gap-10 lg:pb-28 lg:pt-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand/10 px-3.5 py-1.5 text-xs font-semibold text-brand">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand/70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
              </span>
              AI-hosted video podcasts and social clips
            </p>
            <h1 id="hero-title" className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
              Turn your brand{' '}
              <span className="sm:block">
                into{' '}
                <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent dark:from-indigo-300 dark:via-violet-300 dark:to-fuchsia-300">
                  conversations.
                </span>
              </span>
            </h1>
            <p className="mt-4 text-xl font-semibold text-fg/90 sm:text-2xl">Turn conversations into customers.</p>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              BrandCast turns your approved facts into a scripted video podcast, ready-to-post vertical clips, and scheduled social posts — in one simple studio built for mobile and low bandwidth.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/register" className={cta}>
                Get started
                <Icon className="h-4 w-4"><path d="M5 12h14M13 6l6 6-6 6" /></Icon>
              </Link>
              <a href="#how-it-works" className={ctaGhost}>See how it works</a>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
              {['Approval before production', 'Works on phone and desktop', 'Clear credit estimates'].map(item => (
                <li key={item} className="flex items-center gap-1.5">
                  <Icon className="h-4 w-4 text-emerald-500"><path d="m5 12 4.5 4.5L19 7" /></Icon>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Studio preview */}
          <div className="relative mx-auto w-full max-w-xl" aria-hidden="true">
            <p className="sr-only">Studio preview: an approved script goes through script, voice, video, and clips steps, and becomes three vertical social clips.</p>
            <div aria-hidden="true" className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-tr from-indigo-500/20 via-violet-500/10 to-fuchsia-500/20 blur-2xl" />
            <div className="relative rounded-2xl border border-line bg-surface/90 p-2 shadow-2xl shadow-indigo-500/10 backdrop-blur">
              <div className="flex items-center gap-2 px-2 py-1.5">
                <span className="flex gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </span>
                <span className="mx-auto rounded-md bg-bg px-3 py-1 text-[10px] text-muted">app.brandcast.studio</span>
              </div>

              <div className="rounded-xl border border-line bg-bg/60 p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Episode 04</p>
                    <p className="mt-1 text-sm font-semibold sm:text-base">Launch story: The smarter way to listen</p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                    <Icon className="h-3 w-3"><path d="m5 12 4 4 10-9" /></Icon>
                    Approved
                  </span>
                </div>

                <div className="mt-3 rounded-lg border border-line bg-surface p-3">
                  <p className="text-xs leading-relaxed sm:text-sm">
                    “Meet <span className="rounded bg-indigo-500/15 px-1 font-semibold text-indigo-600 dark:text-indigo-300">BrandCast</span> — where your approved facts become a video podcast your customers actually watch.”
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-600 dark:text-violet-300">Script v3</span>
                    <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-600 dark:text-cyan-300">Brand facts locked</span>
                  </div>
                </div>

                <ol className="mt-4 grid grid-cols-4 gap-1.5" aria-label="Production steps">
                  {PIPELINE.map(step => (
                    <li key={step.label} className={`rounded-lg border px-1 py-2 text-center text-[10px] font-semibold sm:text-[11px] ${
                      step.state === 'active'
                        ? 'border-brand/40 bg-brand/10 text-brand shadow-sm shadow-brand/10'
                        : step.state === 'done'
                          ? 'border-line bg-surface text-fg/80'
                          : 'border-line/70 bg-surface/50 text-muted'
                    }`}>
                      <span className={`mx-auto mb-1.5 flex h-4 w-4 items-center justify-center rounded-full ${
                        step.state === 'done' ? 'bg-emerald-500/20 text-emerald-500' : step.state === 'active' ? 'bg-brand text-white' : 'bg-line/70 text-muted'
                      }`}>
                        {step.state === 'done'
                          ? <Icon className="h-2.5 w-2.5"><path d="m5 12 4 4 10-9" /></Icon>
                          : step.state === 'active'
                            ? <Icon className="h-2.5 w-2.5"><path d="M8 5v14l11-7-11-7Z" /></Icon>
                            : <span className="h-1 w-1 rounded-full bg-current" />}
                      </span>
                      {step.label}
                    </li>
                  ))}
                </ol>

                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[
                    ['from-indigo-500/80 via-violet-500/80 to-fuchsia-500/80', 'Clip 1'],
                    ['from-cyan-500/80 via-blue-500/80 to-indigo-500/80', 'Clip 2'],
                    ['from-fuchsia-500/80 via-pink-500/80 to-orange-400/80', 'Clip 3'],
                  ].map(([grad, label]) => (
                    <div key={label} className="min-w-0">
                      <div className={`relative aspect-[9/13] rounded-lg bg-gradient-to-br ${grad} shadow-inner`}>
                        <span className="absolute inset-0 grid place-items-center">
                          <span className="grid h-7 w-7 place-items-center rounded-full bg-white/90 text-indigo-700 shadow">
                            <Icon className="h-3 w-3"><path d="M8 5v14l11-7-11-7Z" /></Icon>
                          </span>
                        </span>
                      </div>
                      <p className="mt-1.5 truncate text-center text-[10px] font-medium text-muted">{label} · 9:16</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bc-float absolute -right-4 top-14 hidden items-center gap-2 rounded-xl border border-line bg-surface/95 px-3 py-2.5 text-xs font-semibold shadow-xl shadow-black/5 backdrop-blur sm:flex" aria-hidden="true">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-500/15 text-emerald-500">
                <Icon className="h-3.5 w-3.5"><path d="m5 12 4 4 10-9" /></Icon>
              </span>
              Script approved
            </div>
            <div className="bc-float bc-float-delay absolute -bottom-10 -left-4 hidden items-center gap-2 rounded-xl border border-line bg-surface/95 px-3 py-2.5 text-xs font-semibold shadow-xl shadow-black/5 backdrop-blur sm:flex" aria-hidden="true">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-fuchsia-500/15 text-fuchsia-500">
                <Icon className="h-3.5 w-3.5"><path d="m12 3 1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3Z" /></Icon>
              </span>
              3 clips ready
            </div>
          </div>
        </div>

        {/* Output strip */}
        <div className="border-y border-line/70 bg-surface/50">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-2 px-5 py-5 text-xs font-medium text-muted sm:px-8 sm:text-sm">
            <span className="mr-1 text-fg/70">One script becomes:</span>
            {['Video podcast episodes', 'Vertical clips', 'Burned-in captions', 'Branded thumbnails', 'YouTube posts', 'Manual publish packages'].map(item => (
              <span key={item} className="rounded-full border border-line bg-surface px-3 py-1.5">{item}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-24 py-20 sm:py-28" aria-labelledby="features-title">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">Everything in one studio</p>
            <h2 id="features-title" className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">From brand facts to published video.</h2>
            <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">No tab hopping, no lost drafts, and no guessing what a job will cost. Every step is connected.</p>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(f => (
              <article key={f.title} className="group rounded-2xl border border-line bg-surface p-6 transition duration-300 hover:-translate-y-1 hover:border-brand/30 hover:shadow-xl hover:shadow-indigo-500/5">
                <span className={`inline-grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br ring-1 ring-inset ring-line ${f.tint}`}>
                  <Icon>{f.icon}</Icon>
                </span>
                <h3 className="mt-5 text-base font-bold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-24 border-y border-line/70 bg-surface/40 py-20 sm:py-28" aria-labelledby="how-title">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">How it works</p>
              <h2 id="how-title" className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Four steps from idea to feed.</h2>
              <p className="mt-4 leading-relaxed text-muted">You stay in control at the points that matter: facts, script approval, and the final publish. The studio handles the rest.</p>
              <Link href="/register" className={`mt-7 ${cta}`}>
                Start your first episode
                <Icon className="h-4 w-4"><path d="M5 12h14M13 6l6 6-6 6" /></Icon>
              </Link>
            </div>
            <ol className="grid gap-4 sm:grid-cols-2">
              {STEPS.map(step => (
                <li key={step.n} className="rounded-2xl border border-line bg-bg p-6 transition hover:border-brand/30 hover:shadow-lg hover:shadow-indigo-500/5">
                  <span className="inline-flex h-10 min-w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 px-2.5 text-sm font-extrabold text-white shadow-md shadow-indigo-600/20">{step.n}</span>
                  <h3 className="mt-4 font-bold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{step.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Bento: studio highlights */}
      <section id="studio" className="scroll-mt-24 py-20 sm:py-28" aria-labelledby="studio-title">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">Built for real teams</p>
            <h2 id="studio-title" className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Safe for your brand. Easy on your phone.</h2>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            <article className="rounded-2xl border border-line bg-surface p-6 md:col-span-2">
              <div className="grid items-center gap-6 sm:grid-cols-2">
                <div>
                  <span className="inline-grid h-11 w-11 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 ring-1 ring-inset ring-line dark:text-emerald-300">
                    <Icon><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-4" /></Icon>
                  </span>
                  <h3 className="mt-4 text-lg font-bold">Approval first, always</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">Nothing goes to video until you approve the script version. Rewrite a single line without starting over, and keep every version for the record.</p>
                </div>
                <div aria-hidden="true" className="rounded-xl border border-line bg-bg p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">Script editor</span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">Ready</span>
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="h-2.5 w-11/12 rounded-full bg-line" />
                    <div className="h-2.5 w-full rounded-full bg-line" />
                    <div className="rounded-lg border border-brand/30 bg-brand/5 p-2">
                      <div className="h-2.5 w-4/5 rounded-full bg-brand/40" />
                      <div className="mt-2 flex gap-1.5">
                        <span className="rounded-md bg-brand/15 px-2 py-0.5 text-[9px] font-semibold text-brand">Rewrite line</span>
                        <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-600 dark:text-emerald-300">Approve v3</span>
                      </div>
                    </div>
                    <div className="h-2.5 w-3/4 rounded-full bg-line" />
                  </div>
                </div>
              </div>
            </article>

            <article className="rounded-2xl border border-line bg-surface p-6">
              <span className="inline-grid h-11 w-11 place-items-center rounded-xl bg-cyan-500/10 text-cyan-600 ring-1 ring-inset ring-line dark:text-cyan-300">
                <Icon><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M11 18h2" /></Icon>
              </span>
              <h3 className="mt-4 text-lg font-bold">Made for mobile and slow networks</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">Write, review, and approve from any browser. Long renders run on the server, so your phone stays free.</p>
            </article>

            <article className="rounded-2xl border border-line bg-surface p-6">
              <span className="inline-grid h-11 w-11 place-items-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-inset ring-line dark:text-violet-300">
                <Icon><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></Icon>
              </span>
              <h3 className="mt-4 text-lg font-bold">Your providers, your keys</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">Connect your own AI provider and models from the admin area. Keys are stored encrypted and used only for your jobs.</p>
            </article>

            <article className="rounded-2xl border border-line bg-surface p-6 md:col-span-2">
              <div className="grid items-center gap-6 sm:grid-cols-2">
                <div>
                  <span className="inline-grid h-11 w-11 place-items-center rounded-xl bg-amber-500/10 text-amber-600 ring-1 ring-inset ring-line dark:text-amber-300">
                    <Icon><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></Icon>
                  </span>
                  <h3 className="mt-4 text-lg font-bold">Know the cost before you produce</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">See a credit estimate for every job. Credits are held while it runs, settled when it ends, and listed in a clear ledger.</p>
                </div>
                <div aria-hidden="true" className="rounded-xl border border-line bg-bg p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">Production estimate</span>
                    <span className="text-xs font-bold">12 credits</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-line">
                    <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" />
                  </div>
                  <div className="mt-2 flex justify-between text-[10px] text-muted">
                    <span>Available: 80</span>
                    <span>Held: 12</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    <span className="rounded-lg bg-surface px-2 py-1.5 text-center text-[10px] font-medium text-muted ring-1 ring-line">Economy</span>
                    <span className="rounded-lg bg-brand/10 px-2 py-1.5 text-center text-[10px] font-semibold text-brand ring-1 ring-brand/30">Standard</span>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 border-y border-line/70 bg-surface/40 py-20 sm:py-28" aria-labelledby="faq-title">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">Questions</p>
            <h2 id="faq-title" className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Good to know</h2>
          </div>
          <div className="mt-10 space-y-3">
            {FAQS.map(item => (
              <details key={item.q} className="group rounded-2xl border border-line bg-bg px-5 open:border-brand/30 open:shadow-lg open:shadow-indigo-500/5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-sm font-semibold sm:text-base [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-muted transition group-open:rotate-45 group-open:border-brand/40 group-open:text-brand" aria-hidden="true">
                    <Icon className="h-3.5 w-3.5"><path d="M12 5v14M5 12h14" /></Icon>
                  </span>
                </summary>
                <p className="pb-5 text-sm leading-relaxed text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-20 sm:py-24" aria-labelledby="cta-title">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="relative isolate overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-14 text-center text-white shadow-2xl shadow-indigo-600/25 sm:px-12 sm:py-16">
            <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-white/15 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -right-16 h-80 w-80 rounded-full bg-fuchsia-300/20 blur-3xl" />
            <h2 id="cta-title" className="relative text-3xl font-extrabold tracking-tight sm:text-4xl">Ready to turn your brand into conversations?</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">Create your studio, add your approved facts, and produce your first episode today.</p>
            <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/register" className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-white px-6 py-3 text-sm font-bold text-indigo-700 shadow-lg transition hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                Create your account
              </Link>
              <Link href="/login" className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/40 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                Log in
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line/70 bg-surface/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">AI-hosted video podcasts and social clips from your approved brand facts. Built for mobile and low bandwidth.</p>
          </div>
          <nav aria-label="Product">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">Product</p>
            <ul className="mt-4 space-y-3 text-sm">
              {NAV_LINKS.map(([label, href]) => (
                <li key={href}><a href={href} className={`text-fg/80 transition hover:text-brand ${linkFocus}`}>{label}</a></li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Account">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">Account</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li><Link href="/login" className={`text-fg/80 transition hover:text-brand ${linkFocus}`}>Log in</Link></li>
              <li><Link href="/register" className={`text-fg/80 transition hover:text-brand ${linkFocus}`}>Create account</Link></li>
              <li><Link href="/forgot-password" className={`text-fg/80 transition hover:text-brand ${linkFocus}`}>Forgot password</Link></li>
              <li><a href="/api/docs" className={`text-fg/80 transition hover:text-brand ${linkFocus}`}>API docs</a></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-line/70">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 py-5 text-xs text-muted sm:flex-row sm:px-8">
            <p>© {new Date().getFullYear()} BrandCast AI Studio. All rights reserved.</p>
            <p>Turn conversations into customers.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
