import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppProvider } from '@/components/providers/app-context';
import { AppShell } from '@/components/shell/app-shell';

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#090c11',
};

export const metadata: Metadata = {
  title: {
    default: 'CodeDNA — Temporal Architecture Intelligence',
    template: '%s | CodeDNA',
  },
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
      <body className="min-h-full bg-[#090c11] text-slate-100">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
