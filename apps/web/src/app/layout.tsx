import './globals.css';
import type { Metadata, Viewport } from 'next';
import { THEME_SCRIPT } from '@/lib/theme';
export const metadata: Metadata = { title: 'BrandCast AI Studio — Turn your brand into conversations', description: 'AI-hosted video podcasts and social clips from your approved brand facts. Script studio, production, clips, credits, and publishing in one simple studio.', openGraph: { title: 'BrandCast AI Studio', description: 'Turn your brand into conversations. Turn conversations into customers.', type: 'website' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en" suppressHydrationWarning className="scroll-smooth"><head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
    <body><a href="#main" className="sr-only focus:not-sr-only">Skip to content</a><main id="main">{children}</main></body></html>);
}
