import type { Metadata } from 'next';
import Link from 'next/link';
import { Navigation } from '@/components/shell';
import './globals.css';
export const metadata: Metadata = { title: { default: 'lsw1-decomp', template: '%s · lsw1-decomp' }, description: 'Matching progress for LEGO Star Wars: The Video Game on GameCube.' };
export const dynamic = 'force-dynamic';
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <header className="site-header">
          <Link className="brand" href="/">lsw1-decomp</Link>
          <Navigation />
          <a className="repo-link" href="https://github.com/ellierocks767/lsw1-decomp">Source ↗</a>
        </header>
        <main id="main-content" tabIndex={-1}>{children}</main>
      </body>
    </html>
  );
}
