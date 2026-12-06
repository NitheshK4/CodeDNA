'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock,
  GitBranch,
  GraduationCap,
  History,
  LayoutDashboard,
  Menu,
  MessageSquareCode,
  Network,
  RefreshCw,
  Scale,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useApp } from '@/components/providers/app-context';
import { DEMO_REPOSITORY, DEMO_USER } from '@/lib/data/repository';
import { CommandPalette } from '@/components/shell/command-palette';
import { SettingsDialog } from '@/components/shell/settings-dialog';
import { DemoBadge } from '@/components/ui/primitives';
import { cn, formatShortDate } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/architecture', label: 'Architecture', icon: Network },
  { href: '/ask', label: 'Ask Codebase', icon: MessageSquareCode },
  { href: '/timeline', label: 'Timeline', icon: History },
  { href: '/impact', label: 'Impact Analysis', icon: Activity },
  { href: '/decisions', label: 'Decisions', icon: Scale },
  { href: '/onboarding', label: 'Onboarding', icon: GraduationCap },
];

function CodeDnaMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1.5"
        y="1.5"
        width="21"
        height="21"
        rx="5"
        fill="#0d1724"
        stroke="#22d3ee"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <path
        d="M7 6.5C9.5 6.5 14.5 9.5 17 12C14.5 14.5 9.5 17.5 7 17.5"
        stroke="#22d3ee"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M17 6.5C14.5 6.5 9.5 9.5 7 12C9.5 14.5 14.5 17.5 17 17.5"
        stroke="#818cf8"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="7" cy="6.5" r="1.4" fill="#22d3ee" />
      <circle cx="17" cy="17.5" r="1.4" fill="#818cf8" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    repositorySlug,
    branch,
    setBranch,
    sidebarCollapsed,
    toggleSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    setCommandPaletteOpen,
    setSettingsOpen,
    lastIndexedAt,
    isReindexing,
    reindexProgress,
    triggerReindex,
    showDemoBanners,
    toasts,
    dismissToast,
    pauseToastTimer,
    resumeToastTimer,
  } = useApp();

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  const renderSidebarContent = (isMobileDrawer = false) => {
    const collapsed = !isMobileDrawer && sidebarCollapsed;
    return (
      <div className="flex h-full flex-col justify-between bg-[#0c1017] text-slate-200">
        <div>
          {/* Brand */}
          <div
            className={cn(
              'flex h-14 items-center border-b border-slate-800/80 px-3',
              collapsed ? 'justify-center' : 'justify-between'
            )}
          >
            <Link
              href="/"
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center gap-2.5 rounded-md px-1 py-1"
            >
              <CodeDnaMark />
              {!collapsed && (
                <div className="leading-tight">
                  <span className="block text-sm font-semibold tracking-tight text-slate-100">
                    CodeDNA
                  </span>
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-cyan-400/90">
                    Arch Memory
                  </span>
                </div>
              )}
            </Link>
            {isMobileDrawer ? (
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation drawer"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className={cn(
                  'rounded p-1 text-slate-400 hover:bg-slate-800/80 hover:text-slate-100',
                  collapsed && 'hidden'
                )}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {collapsed && !isMobileDrawer && (
            <div className="flex justify-center border-b border-slate-800/70 py-2">
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label="Expand sidebar"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-300"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Repository Switcher */}
          {!collapsed && (
            <div className="border-b border-slate-800/80 px-3 py-3">
              <div className="rounded-md border border-slate-800 bg-[#111722] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Repository
                  </span>
                  <DemoBadge compact />
                </div>
                <div className="mt-1 truncate font-mono text-xs font-medium text-slate-100">
                  {repositorySlug}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <GitBranch className="h-3 w-3 text-indigo-400" aria-hidden="true" />
                  <span className="font-mono">{branch}</span>
                </div>
              </div>
            </div>
          )}

          {/* Primary Navigation */}
          <nav aria-label="Primary" className="px-2 py-3">
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileNavOpen(false)}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-3 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
                        collapsed && 'justify-center px-2',
                        active
                          ? 'bg-cyan-500/12 text-cyan-200 ring-1 ring-cyan-500/30'
                          : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          active ? 'text-cyan-400' : 'text-slate-400'
                        )}
                        aria-hidden="true"
                      />
                      {!collapsed && <span>{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {/* Bottom Settings & User Card */}
        <div className="border-t border-slate-800/80 p-2.5 space-y-2">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setSettingsOpen(true);
            }}
            title={collapsed ? 'Settings' : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-xs font-medium text-slate-400 hover:bg-slate-800/60 hover:text-slate-100',
              collapsed && 'justify-center px-2'
            )}
          >
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Settings</span>}
          </button>

          <div
            className={cn(
              'flex items-center gap-2.5 rounded-md border border-slate-800/90 bg-[#111722] p-2',
              collapsed && 'justify-center p-1.5'
            )}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-indigo-500/20 font-mono text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/30">
              {DEMO_USER.initials}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-slate-200">
                  {DEMO_USER.name}
                </div>
                <div className="truncate text-[11px] text-slate-400">
                  {DEMO_USER.role}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#090c11] text-slate-100">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-50 rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
      >
        Skip to main content
      </a>

      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={cn(
          'hidden shrink-0 border-r border-slate-800/80 transition-[width] duration-200 motion-reduce:transition-none lg:block',
          sidebarCollapsed ? 'w-16' : 'w-60'
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile/Tablet Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="relative z-50 h-full w-64 border-r border-slate-800 bg-[#0c1017]"
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b0f16]/95 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between gap-3 px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-md border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-2 truncate">
                <span className="hidden font-mono text-xs font-semibold text-slate-200 sm:inline">
                  {repositorySlug}
                </span>
                <span className="hidden text-slate-600 sm:inline">/</span>

                <label htmlFor="branch-selector" className="visually-hidden">
                  Active branch
                </label>
                <div className="relative flex items-center">
                  <GitBranch
                    className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-indigo-400"
                    aria-hidden="true"
                  />
                  <select
                    id="branch-selector"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="h-8 rounded-md border border-slate-800 bg-[#111722] pl-7 pr-6 font-mono text-xs text-slate-200 hover:border-slate-700 focus:border-cyan-500/60"
                  >
                    {DEMO_REPOSITORY.branches.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="hidden md:block">
                  <DemoBadge />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Global Command Palette Trigger */}
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="flex h-8 items-center gap-2 rounded-md border border-slate-800 bg-[#111722] px-2.5 text-xs text-slate-400 hover:border-slate-700 hover:text-slate-200"
              >
                <Search className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span className="hidden sm:inline">Search symbols, modules...</span>
                <kbd className="hidden rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 md:inline">
                  ⌘K
                </kbd>
              </button>

              {/* Last-indexed status */}
              <div
                className="hidden items-center gap-1.5 font-mono text-[11px] text-slate-400 xl:flex"
                title={`Last indexed at ${lastIndexedAt}`}
              >
                <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Indexed {formatShortDate(lastIndexedAt)}</span>
              </div>

              {/* Re-index button */}
              <button
                type="button"
                onClick={triggerReindex}
                disabled={isReindexing}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors',
                  isReindexing
                    ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                )}
              >
                <RefreshCw
                  className={cn(
                    'h-3.5 w-3.5',
                    isReindexing && 'animate-spin motion-reduce:animate-none'
                  )}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {isReindexing
                    ? `Indexing ${reindexProgress}%`
                    : 'Re-index repository'}
                </span>
                <span className="sm:hidden">{isReindexing ? `${reindexProgress}%` : 'Re-index'}</span>
              </button>
            </div>
          </div>

          {isReindexing && (
            <div className="h-0.5 w-full bg-slate-900" role="progressbar" aria-valuenow={reindexProgress} aria-valuemin={0} aria-valuemax={100}>
              <div
                className="h-full bg-cyan-400 transition-all duration-200"
                style={{ width: `${reindexProgress}%` }}
              />
            </div>
          )}

          {showDemoBanners && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 bg-[#0d121a] px-4 py-1.5 text-[11px] text-slate-400 lg:px-6">
              <span>
                <strong className="font-medium text-cyan-300">Demo mode:</strong>{' '}
                Showing seeded architecture data for <span className="font-mono text-slate-200">{repositorySlug}</span> ({branch}). Explanations, graph traces, and impact runs are deterministic local simulations.
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="font-mono text-[11px] text-cyan-400 hover:underline"
              >
                Adapter status
              </button>
            </div>
          )}
        </header>

        <main id="main-content" tabIndex={-1} className="tech-grid-bg flex-1 px-4 py-6 lg:px-6">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      {/* Accessible Toast Notification Region */}
      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            onMouseEnter={() => pauseToastTimer(toast.id)}
            onMouseLeave={() => resumeToastTimer(toast.id)}
            onFocus={() => pauseToastTimer(toast.id)}
            onBlur={() => resumeToastTimer(toast.id)}
            className="pointer-events-auto flex items-start justify-between gap-3 rounded-lg border border-slate-700/80 bg-[#121822] p-3 shadow-xl"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-100">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-[11px] text-slate-400">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label={`Dismiss notification: ${toast.title}`}
              className="inline-flex min-h-6 min-w-6 items-center justify-center rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <CommandPalette />
      <SettingsDialog />
    </div>
  );
}
