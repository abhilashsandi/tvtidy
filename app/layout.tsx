import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'TVTidy',
  description: 'See what every preloaded app on your Android or Google TV does, and turn off the ones you don’t want, with a backup and an undo log',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <nav className="border-line border-b">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 text-sm sm:px-8">
            <Link href="/" className="font-semibold">
              TVTidy
            </Link>
            <Link href="/" className="text-muted hover:text-ink">
              Packages
            </Link>
            <Link href="/log" className="text-muted hover:text-ink">
              Undo log
            </Link>
          </div>
        </nav>
        <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">{children}</main>
      </body>
    </html>
  );
}
