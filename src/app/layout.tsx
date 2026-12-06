import type { Metadata } from 'next';
import './globals.css';
import { AppProvider } from '@/components/providers/app-context';
import { AppShell } from '@/components/shell/app-shell';

export const metadata: Metadata = {
  title: 'CodeDNA — Temporal Architecture Intelligence',
  description:
    'Software architecture memory platform for exploring module dependencies, Git architectural history, grounded codebase Q&A, and change impact.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <meta name="color-scheme" content="dark" />
      </head>
      <body className="min-h-full bg-[#090c11] text-slate-100">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
